"""
Expected income vs. spending, with a real machine-learning forecast (scikit-learn).

What the model does
-------------------
The farm's completed monthly expense totals form a short time series. Four regression models
are fitted to it and compared with rolling-origin cross-validation (train on the first k months,
predict month k+1, repeat) - the honest way to score a forecaster, because it never lets a model
see the month it is predicting:

* ``mean``       - flat average (the baseline every other model has to beat)
* ``linear``     - ordinary least-squares trend line
* ``robust``     - Huber regression: a trend line that is not dragged around by one-off months
                   (e.g. a big feed stock-up)
* ``quadratic``  - Ridge-regularised curve (only tried once there are 6+ months of history)

The model with the lowest cross-validated error wins (a simpler model wins ties). It is then
refitted on all months and used to:

* draw the fitted line through past months,
* predict the current month and the next three, each with an 80% range taken from the
  cross-validated error, and
* label the direction of spending: increasing, decreasing or stable.

Everything runs inside the Django process - no external service, no data leaves the server.
With fewer than 3 completed months there is nothing to learn from, so no model is fitted and the
response says so instead of inventing a trend.
"""
import calendar
import warnings
from collections import defaultdict
from datetime import date
from decimal import Decimal

import numpy as np
from django.utils import timezone
from sklearn.dummy import DummyRegressor
from sklearn.linear_model import HuberRegressor, LinearRegression, Ridge
from sklearn.metrics import r2_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures, StandardScaler

from .ai import ZERO, _add_months, _key, _money, _month_start
from .models import ExpectedIncome, FarmExpense

HORIZON = 3                 # months ahead of the current one
Z_80 = 1.2816               # z-score for an 80% two-sided range
MIN_MONTHS_TO_FIT = 3
MIN_MONTHS_QUADRATIC = 6

MODEL_LABELS = {
    'mean': 'Average baseline',
    'linear': 'Linear trend (least squares)',
    'robust': 'Robust trend (Huber regression)',
    'quadratic': 'Curved trend (Ridge regression)',
}
# Order = simplicity; used to break near-ties in favour of the simpler model.
_ORDER = ['mean', 'linear', 'robust', 'quadratic']


def _make_model(name: str):
    if name == 'mean':
        return DummyRegressor(strategy='mean')
    if name == 'linear':
        return LinearRegression()
    if name == 'robust':
        return make_pipeline(StandardScaler(), HuberRegressor(epsilon=1.35, alpha=1e-4, max_iter=2000))
    if name == 'quadratic':
        return make_pipeline(PolynomialFeatures(2, include_bias=False), StandardScaler(), Ridge(alpha=1.0))
    raise ValueError(name)


def _fit_predict(name, x_train, y_train, x_new):
    model = _make_model(name)
    with warnings.catch_warnings():
        warnings.simplefilter('ignore')
        model.fit(x_train, y_train)
        return model.predict(x_new)


def _cv_errors(name, x, y):
    """Rolling-origin cross-validation: absolute errors of one-step-ahead predictions."""
    n = len(y)
    start = max(3, n // 2) if n >= 5 else 2
    errors = []
    for i in range(start, n):
        pred = _fit_predict(name, x[:i], y[:i], x[i:i + 1])[0]
        errors.append(float(y[i] - pred))
    return errors


def fit_and_forecast(values, steps: int = HORIZON + 1):
    """Fit, compare and select a model on monthly totals; forecast ``steps`` months ahead.

    ``values`` are completed-month spending totals, oldest first. Returns ``None`` when there are
    too few months to learn from, otherwise a dict with the chosen model, its CV score, the fitted
    values, the forecasts with 80% bounds, and the trend direction.
    """
    y = np.asarray([float(v) for v in values], dtype=float)
    n = len(y)
    if n < MIN_MONTHS_TO_FIT:
        return None
    x = np.arange(n, dtype=float).reshape(-1, 1)

    scores = {}
    for name in _ORDER:
        if name == 'quadratic' and n < MIN_MONTHS_QUADRATIC:
            continue
        errs = _cv_errors(name, x, y)
        if not errs:
            continue
        scores[name] = {
            'mae': float(np.mean(np.abs(errs))),
            'rmse': float(np.sqrt(np.mean(np.square(errs)))),
        }
    best_mae = min(s['mae'] for s in scores.values())
    # Simplest model whose error is within 2% of the best one.
    chosen = next(name for name in _ORDER if name in scores and scores[name]['mae'] <= best_mae * 1.02 + 1e-9)

    fitted = _fit_predict(chosen, x, y, x)
    x_future = np.arange(n, n + steps, dtype=float).reshape(-1, 1)
    preds = _fit_predict(chosen, x, y, x_future)

    ceiling = max(float(y.max()) * 2.0, 1.0)
    preds = np.clip(preds, 0.0, ceiling)
    fitted = np.clip(fitted, 0.0, ceiling)

    sigma = scores[chosen]['rmse']
    forecasts = []
    for h, p in enumerate(preds, start=1):
        spread = Z_80 * sigma * (1 + 0.15 * (h - 1))     # uncertainty grows with distance
        forecasts.append({'value': float(p), 'lower': max(0.0, float(p) - spread), 'upper': float(p) + spread})

    mean_y = float(y.mean())
    r2 = float(r2_score(y, fitted)) if float(np.var(y)) > 0 else None

    # Direction: where the chosen model says spending is heading, relative to typical spend.
    if chosen == 'mean' or len(preds) < 2 or mean_y <= 0:
        slope = 0.0
    else:
        slope = float((preds[-1] - preds[0]) / (len(preds) - 1))
    rel = slope / mean_y if mean_y > 0 else 0.0
    direction = 'increasing' if rel > 0.03 else 'decreasing' if rel < -0.03 else 'stable'

    rel_err = scores[chosen]['mae'] / mean_y if mean_y > 0 else 1.0
    if n >= 9 and rel_err < 0.20:
        confidence = 'high'
    elif n >= 5 and rel_err < 0.40:
        confidence = 'medium'
    else:
        confidence = 'low'

    return {
        'name': chosen,
        'label': MODEL_LABELS[chosen],
        'n_months': n,
        'cv_mae': scores[chosen]['mae'],
        'cv_rmse': sigma,
        'cv_relative_error_pct': round(rel_err * 100, 1),
        'r2': round(r2, 3) if r2 is not None else None,
        'slope_per_month': slope,
        'direction': direction,
        'confidence': confidence,
        'candidates': {k: round(v['mae'], 2) for k, v in scores.items()},
        'fitted': [float(v) for v in fitted],
        'forecasts': forecasts,
    }


# --------------------------------------------------------------------------------------------
# Database-backed overview used by the Expenses page and the Dashboard
# --------------------------------------------------------------------------------------------

def _income_lookup():
    """Return f(month_start) -> (amount | None, inherited: bool)."""
    rows = list(ExpectedIncome.objects.order_by('month').values_list('month', 'amount'))

    def lookup(ms: date):
        best = None
        for m, amount in rows:
            if m <= ms:
                best = (m, amount)
            else:
                break
        if best is None:
            return None, False
        return best[1], best[0] != ms

    return lookup


def _status(pct):
    if pct is None:
        return 'no_income'
    if pct > 100:
        return 'over'
    if pct >= 80:
        return 'warning'
    return 'ok'


def build_budget_overview(months: int = 12, today: date = None):
    today = today or timezone.localdate()
    months = max(4, min(int(months), 24))
    cur_start = _month_start(today)
    first = _add_months(cur_start, -(months - 1))
    month_starts = [_add_months(first, i) for i in range(months)]

    totals = defaultdict(Decimal)
    for d, amount in FarmExpense.objects.filter(expense_date__gte=first, expense_date__lte=today) \
            .values_list('expense_date', 'amount'):
        totals[_key(d)] += amount

    income_for = _income_lookup()
    completed_starts = month_starts[:-1]
    completed = [totals[_key(ms)] for ms in completed_starts]
    # Months before the farm began logging expenses are "no data", not "zero spend".
    lead = 0
    while lead < len(completed) and completed[lead] == 0:
        lead += 1
    train_values = completed[lead:]

    result = fit_and_forecast(train_values)

    dim = calendar.monthrange(today.year, today.month)[1]
    elapsed = today.day
    mtd = totals[_key(cur_start)]

    series = []
    for i, ms in enumerate(completed_starts):
        income, inherited = income_for(ms)
        fitted = None
        if result and i >= lead:
            fitted = _money(max(0.0, result['fitted'][i - lead]))
        series.append({
            'month': _key(ms), 'label': ms.strftime('%b %Y'), 'kind': 'actual',
            'spent': _money(completed[i]), 'fitted': fitted,
            'predicted': None, 'lower': None, 'upper': None,
            'expected_income': _money(income) if income is not None else None,
            'expected_inherited': inherited if income is not None else False,
        })

    # ---- current month: month-to-date, model estimate and a blended month-end projection
    model_cur = result['forecasts'][0] if result else None
    runrate = (float(mtd) / elapsed * dim) if elapsed >= 5 else None
    projected = None
    if model_cur and runrate is not None:
        w = elapsed / dim                       # trust the actual run-rate more as the month fills in
        projected = w * runrate + (1 - w) * model_cur['value']
    elif model_cur:
        projected = model_cur['value']
    elif runrate is not None:
        projected = runrate
    if projected is not None:
        projected = max(projected, float(mtd))   # cannot end the month below what is already spent

    cur_income, cur_inherited = income_for(cur_start)
    series.append({
        'month': _key(cur_start), 'label': cur_start.strftime('%b %Y'), 'kind': 'current',
        'spent': _money(mtd), 'fitted': None,
        'predicted': _money(projected) if projected is not None else None,
        'lower': _money(model_cur['lower']) if model_cur else None,
        'upper': _money(model_cur['upper']) if model_cur else None,
        'expected_income': _money(cur_income) if cur_income is not None else None,
        'expected_inherited': cur_inherited if cur_income is not None else False,
    })

    if result:
        for h in range(1, HORIZON + 1):
            ms = _add_months(cur_start, h)
            f = result['forecasts'][h]
            income, inherited = income_for(ms)
            series.append({
                'month': _key(ms), 'label': ms.strftime('%b %Y'), 'kind': 'forecast',
                'spent': None, 'fitted': None,
                'predicted': _money(f['value']), 'lower': _money(f['lower']), 'upper': _money(f['upper']),
                'expected_income': _money(income) if income is not None else None,
                'expected_inherited': inherited if income is not None else False,
            })

    # ---- this month against expected income
    pct_used = round(float(mtd / cur_income * 100), 1) if cur_income else None
    projected_pct = round(projected / float(cur_income) * 100, 1) if (cur_income and projected is not None) else None
    remaining = (cur_income - mtd) if cur_income is not None else None
    days_left = dim - elapsed
    daily_left = (remaining / days_left) if (remaining is not None and remaining > 0 and days_left > 0) else None
    status = _status(pct_used if pct_used is not None else None)
    if status in ('ok', 'warning') and projected_pct is not None and projected_pct > 100:
        status = 'warning'

    if result:
        model = {k: result[k] for k in (
            'name', 'label', 'n_months', 'cv_relative_error_pct', 'r2', 'direction', 'confidence')}
        model['cv_mae'] = _money(result['cv_mae'])
        model['slope_per_month'] = _money(result['slope_per_month'])
        model['candidates_cv_mae'] = result['candidates']
        model['library'] = 'scikit-learn'
        model['trained'] = True
        model['note'] = None
    else:
        model = {
            'name': None, 'label': 'Not enough history', 'n_months': len(train_values), 'direction': 'unknown',
            'confidence': 'none', 'trained': False, 'library': 'scikit-learn',
            'note': f'Needs at least {MIN_MONTHS_TO_FIT} completed months of expenses to learn a trend '
                    f'({len(train_values)} so far).',
        }

    return {
        'generated_for': today.isoformat(),
        'currency': 'INR',
        'month': {
            'month': _key(cur_start),
            'label': cur_start.strftime('%B %Y'),
            'expected_income': _money(cur_income) if cur_income is not None else None,
            'expected_inherited': cur_inherited if cur_income is not None else False,
            'spent': _money(mtd),
            'remaining': _money(remaining) if remaining is not None else None,
            'pct_used': pct_used,
            'projected_month_end': _money(projected) if projected is not None else None,
            'projected_pct': projected_pct,
            'status': status,
            'days_elapsed': elapsed,
            'days_in_month': dim,
            'daily_allowance_left': _money(daily_left) if daily_left is not None else None,
        },
        'model': model,
        'series': series,
    }
