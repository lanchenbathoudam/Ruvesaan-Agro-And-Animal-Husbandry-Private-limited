"""Analytical Aggregation APIs for DairyTrack (Phase 7)."""
from decimal import Decimal, ROUND_HALF_UP
from datetime import date, datetime, timedelta
from collections import defaultdict
from django.utils import timezone
from django.db.models import Sum, Avg, Count
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import permissions, status

from apps.cows.models import Cow
from apps.production.models import MilkRecord
from apps.production.services import effective_session_litres, sum_litres
from apps.supply.models import SupplyRecord
from apps.finance.models import Payment


def _parse_date(val: str | None, fallback: date) -> date:
    if not val:
        return fallback
    try:
        return datetime.strptime(val, '%Y-%m-%d').date()
    except ValueError:
        return fallback


def build_period_analytics(
    period: str,
    start_date: date,
    end_date: date,
    cow_id: int | None = None,
    session_filter: str | None = None,
):
    """
    Shared deterministic analytics engine used by both screen APIs and PDF/Excel exports
    to guarantee 100% metric parity across screens and exported files.
    """
    if start_date > end_date:
        start_date, end_date = end_date, start_date

    base_qs = MilkRecord.objects.filter(
        production_date__gte=start_date,
        production_date__lte=end_date,
    ).select_related('cow')

    if cow_id:
        base_qs = base_qs.filter(cow_id=cow_id)
    if session_filter in ('MORNING', 'EVENING'):
        base_qs = base_qs.filter(session=session_filter)

    # Whole-herd measured totals take precedence over per-cow sums (herd-wide views only).
    if cow_id:
        rows = [(r.production_date, r.session, r.quantity_litres) for r in base_qs]
    else:
        rows = [(d, sess, v) for (d, sess), v in effective_session_litres(start_date, end_date, session_filter).items()]
    total_litres = sum((v for _d, _s, v in rows), Decimal('0.00'))
    morning_litres = sum((v for _d, sess, v in rows if sess == 'MORNING'), Decimal('0.00'))
    evening_litres = sum((v for _d, sess, v in rows if sess == 'EVENING'), Decimal('0.00'))

    if total_litres > Decimal('0.00'):
        morning_pct = ((morning_litres / total_litres) * Decimal('100')).quantize(Decimal('0.1'), rounding=ROUND_HALF_UP)
        evening_pct = (Decimal('100.0') - morning_pct).quantize(Decimal('0.1'), rounding=ROUND_HALF_UP)
    else:
        morning_pct = Decimal('0.0')
        evening_pct = Decimal('0.0')

    # Producing cows & average per producing cow (.order_by() clears Meta.ordering before distinct)
    producing_cow_ids = list(base_qs.order_by().values_list('cow_id', flat=True).distinct())
    producing_cows_count = len(producing_cow_ids)
    avg_per_producing_cow = (
        (total_litres / Decimal(producing_cows_count)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        if producing_cows_count > 0
        else Decimal('0.00')
    )

    # Daily totals map for highest/lowest day + missing-day detection
    daily_map: dict[date, dict] = defaultdict(lambda: {
        'morning': Decimal('0.00'),
        'evening': Decimal('0.00'),
        'total': Decimal('0.00'),
        'records_count': 0,
        'sessions': set(),
    })
    for d, sess, qty in rows:
        entry = daily_map[d]
        if sess == 'MORNING':
            entry['morning'] += qty
        else:
            entry['evening'] += qty
        entry['total'] += qty
        entry['records_count'] += 1
        entry['sessions'].add(sess)

    total_calendar_days = (end_date - start_date).days + 1
    days_with_records = len(daily_map)
    missing_days_count = max(0, total_calendar_days - days_with_records)

    active_cows_count = Cow.objects.filter(status='ACTIVE').count()
    partial_session_days = sum(1 for d in daily_map.values() if len(d['sessions']) < 2)
    today = timezone.localdate()
    includes_open_today = end_date >= today

    incomplete_reasons = []
    if missing_days_count > 0:
        incomplete_reasons.append(f"{missing_days_count} day(s) with no recorded production")
    if partial_session_days > 0 and not session_filter:
        incomplete_reasons.append(f"{partial_session_days} day(s) missing a morning or evening session")
    if includes_open_today:
        incomplete_reasons.append("Includes current unclosed farm day")

    is_incomplete_period = len(incomplete_reasons) > 0

    highest_day = None
    lowest_day = None
    if daily_map:
        sorted_days = sorted(daily_map.items(), key=lambda kv: kv[1]['total'])
        low_d, low_v = sorted_days[0]
        high_d, high_v = sorted_days[-1]
        lowest_day = {"date": low_d.isoformat(), "total_litres": f"{low_v['total']:.2f}"}
        highest_day = {"date": high_d.isoformat(), "total_litres": f"{high_v['total']:.2f}"}

    # Period-over-period change against equal-length preceding window
    prev_end = start_date - timedelta(days=1)
    prev_start = prev_end - timedelta(days=total_calendar_days - 1)
    if cow_id:
        prev_qs = MilkRecord.objects.filter(
            production_date__gte=prev_start,
            production_date__lte=prev_end,
            cow_id=cow_id,
        )
        if session_filter in ('MORNING', 'EVENING'):
            prev_qs = prev_qs.filter(session=session_filter)
        previous_period_litres = prev_qs.aggregate(Sum('quantity_litres'))['quantity_litres__sum'] or Decimal('0.00')
    else:
        previous_period_litres = sum_litres(effective_session_litres(prev_start, prev_end, session_filter))
    if previous_period_litres > Decimal('0.00'):
        change_pct = (((total_litres - previous_period_litres) / previous_period_litres) * Decimal('100')).quantize(
            Decimal('0.1'), rounding=ROUND_HALF_UP
        )
    else:
        change_pct = None

    # Build period buckets: daily, weekly, monthly, yearly
    buckets_map: dict[str, dict] = {}
    if period == 'daily':
        curr = start_date
        while curr <= end_date:
            key = curr.isoformat()
            d_info = daily_map.get(curr)
            m_val = d_info['morning'] if d_info else Decimal('0.00')
            e_val = d_info['evening'] if d_info else Decimal('0.00')
            tot_val = d_info['total'] if d_info else Decimal('0.00')
            is_inc = (d_info is None) or (len(d_info['sessions']) < 2 and not session_filter)
            buckets_map[key] = {
                "period_key": key,
                "label": curr.strftime('%b %d'),
                "morning_litres": f"{m_val:.2f}",
                "evening_litres": f"{e_val:.2f}",
                "total_litres": f"{tot_val:.2f}",
                "is_incomplete": is_inc,
            }
            curr += timedelta(days=1)
    else:
        grouped: dict[str, dict] = defaultdict(lambda: {
            'label': '',
            'morning': Decimal('0.00'),
            'evening': Decimal('0.00'),
            'total': Decimal('0.00'),
            'days': set(),
        })
        for d, sess, qty in sorted(rows, key=lambda r: (r[0], r[1])):
            if period == 'weekly':
                iso_year, iso_week, _ = d.isocalendar()
                key = f"{iso_year}-W{iso_week:02d}"
                label = f"W{iso_week:02d} ({d.strftime('%b')})"
            elif period == 'monthly':
                key = d.strftime('%Y-%m')
                label = d.strftime('%b %Y')
            else:  # yearly
                key = str(d.year)
                label = str(d.year)
            g = grouped[key]
            g['label'] = label
            if sess == 'MORNING':
                g['morning'] += qty
            else:
                g['evening'] += qty
            g['total'] += qty
            g['days'].add(d)

        for key in sorted(grouped.keys()):
            g = grouped[key]
            expected_days = 7 if period == 'weekly' else (30 if period == 'monthly' else 365)
            buckets_map[key] = {
                "period_key": key,
                "label": g['label'],
                "morning_litres": f"{g['morning']:.2f}",
                "evening_litres": f"{g['evening']:.2f}",
                "total_litres": f"{g['total']:.2f}",
                "days_recorded": len(g['days']),
                "is_incomplete": len(g['days']) < expected_days,
            }

    # Cow-wise performance across selected filter
    cow_qs = Cow.objects.filter(id=cow_id) if cow_id else Cow.objects.all()
    cow_perf = []
    for cow in cow_qs:
        c_recs = base_qs.filter(cow=cow)
        c_m = c_recs.filter(session='MORNING').aggregate(Sum('quantity_litres'))['quantity_litres__sum'] or Decimal('0.00')
        c_e = c_recs.filter(session='EVENING').aggregate(Sum('quantity_litres'))['quantity_litres__sum'] or Decimal('0.00')
        c_tot = c_m + c_e
        c_cnt = c_recs.count()
        c_avg = (c_tot / Decimal(c_cnt)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP) if c_cnt > 0 else Decimal('0.00')
        cow_perf.append({
            "cow_id": cow.id,
            "cow_code": cow.cow_code,
            "display_name": cow.display_name,
            "breed": cow.breed,
            "status": cow.status,
            "morning_litres": f"{c_m:.2f}",
            "evening_litres": f"{c_e:.2f}",
            "total_litres": f"{c_tot:.2f}",
            "avg_per_session": f"{c_avg:.2f}",
            "recorded_sessions": c_cnt,
        })

    cow_perf.sort(key=lambda x: Decimal(x['total_litres']), reverse=True)
    for idx, item in enumerate(cow_perf, start=1):
        item['rank'] = idx

    active_perf = [c for c in cow_perf if c['status'] == 'ACTIVE']
    top_performers = active_perf[:3]
    low_performers = list(reversed(active_perf[-3:])) if len(active_perf) > 3 else list(reversed(active_perf))

    return {
        "period": period,
        "date_from": start_date.isoformat(),
        "date_to": end_date.isoformat(),
        "total_calendar_days": total_calendar_days,
        "days_with_records": days_with_records,
        "missing_days_count": missing_days_count,
        "is_incomplete_period": is_incomplete_period,
        "incomplete_reasons": incomplete_reasons,
        "summary": {
            "total_litres": f"{total_litres:.2f}",
            "morning_litres": f"{morning_litres:.2f}",
            "evening_litres": f"{evening_litres:.2f}",
            "morning_pct": str(morning_pct),
            "evening_pct": str(evening_pct),
            "active_cows_count": active_cows_count,
            "producing_cows_count": producing_cows_count,
            "avg_per_producing_cow": f"{avg_per_producing_cow:.2f}",
            "highest_day": highest_day,
            "lowest_day": lowest_day,
            "previous_period_litres": f"{previous_period_litres:.2f}",
            "period_change_pct": str(change_pct) if change_pct is not None else None,
        },
        "buckets": list(buckets_map.values()),
        "cow_performance": cow_perf,
        "top_performers": top_performers,
        "low_performers": low_performers,
    }


class PeriodSummaryAnalyticsView(APIView):
    """
    GET /api/analytics/summary/?period=daily|weekly|monthly|yearly&date_from=YYYY-MM-DD&date_to=YYYY-MM-DD
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        period = request.query_params.get('period', 'daily').lower()
        if period not in ('daily', 'weekly', 'monthly', 'yearly'):
            return Response({"error": "Invalid period. Choose daily, weekly, monthly, or yearly."}, status=status.HTTP_400_BAD_REQUEST)

        today = timezone.localdate()
        default_days = {'daily': 13, 'weekly': 55, 'monthly': 179, 'yearly': 364}[period]
        start_date = _parse_date(request.query_params.get('date_from'), today - timedelta(days=default_days))
        end_date = _parse_date(request.query_params.get('date_to'), today)
        cow_param = request.query_params.get('cow')
        cow_id = int(cow_param) if cow_param and cow_param.isdigit() else None
        session_filter = request.query_params.get('session')

        return Response(build_period_analytics(period, start_date, end_date, cow_id=cow_id, session_filter=session_filter))


class DailyAnalyticsView(APIView):
    """
    GET /api/analytics/daily/?days=7
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        days = int(request.query_params.get('days', 7))
        days = min(max(days, 1), 90)

        end_date = timezone.localdate()
        start_date = end_date - timedelta(days=days - 1)
        data = build_period_analytics('daily', start_date, end_date)
        return Response({
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "days_count": len(data['buckets']),
            "series": [
                {
                    "date": b['period_key'],
                    "day_name": datetime.strptime(b['period_key'], '%Y-%m-%d').strftime('%a'),
                    "morning_litres": b['morning_litres'],
                    "evening_litres": b['evening_litres'],
                    "total_litres": b['total_litres'],
                    "is_incomplete": b['is_incomplete'],
                }
                for b in data['buckets']
            ],
        })


class MonthlyAnalyticsView(APIView):
    """GET /api/analytics/monthly/"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        today = timezone.localdate()
        start_date = _parse_date(request.query_params.get('date_from'), today - timedelta(days=364))
        end_date = _parse_date(request.query_params.get('date_to'), today)
        return Response(build_period_analytics('monthly', start_date, end_date))


class YearlyAnalyticsView(APIView):
    """GET /api/analytics/yearly/"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        today = timezone.localdate()
        start_date = _parse_date(request.query_params.get('date_from'), date(today.year - 2, 1, 1))
        end_date = _parse_date(request.query_params.get('date_to'), today)
        return Response(build_period_analytics('yearly', start_date, end_date))


class CowRankingView(APIView):
    """
    GET /api/analytics/cow-ranking/?days=30
    Ranks cows by milk yield over the given time window.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        days = int(request.query_params.get('days', 30))
        end_date = timezone.localdate()
        start_date = end_date - timedelta(days=days - 1)
        data = build_period_analytics('daily', start_date, end_date)
        return Response(data['cow_performance'])


class DashboardSummaryView(APIView):
    """
    GET /api/analytics/dashboard/
    Single aggregate payload serving the main operational dashboard.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        today = timezone.localdate()
        yesterday = today - timedelta(days=1)
        seven_days_ago = today - timedelta(days=7)
        first_of_month = today.replace(day=1)

        total_cows = Cow.objects.count()
        producing_cows = Cow.objects.filter(status='ACTIVE').count()
        dry_cows = Cow.objects.filter(status='DRY').count()
        sick_cows = Cow.objects.filter(status='SICK').count()

        eff = effective_session_litres(min(first_of_month, seven_days_ago, yesterday), today)
        m_today = eff.get((today, 'MORNING'), Decimal('0.00'))
        e_today = eff.get((today, 'EVENING'), Decimal('0.00'))
        today_total = m_today + e_today

        yest_total = sum((v for (d, _s), v in eff.items() if d == yesterday), Decimal('0.00'))
        week_total = sum((v for (d, _s), v in eff.items() if d >= seven_days_ago), Decimal('0.00'))
        month_total = sum((v for (d, _s), v in eff.items() if d >= first_of_month), Decimal('0.00'))

        total_billed = SupplyRecord.objects.aggregate(Sum('total_amount'))['total_amount__sum'] or Decimal('0.00')
        total_paid = Payment.objects.aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')
        outstanding = total_billed - total_paid

        top_cow_data = None
        top_cow_record = (
            MilkRecord.objects.filter(production_date__gte=seven_days_ago)
            .values('cow__id', 'cow__cow_code', 'cow__display_name')
            .annotate(total=Sum('quantity_litres'))
            .order_by('-total')
            .first()
        )
        if top_cow_record:
            top_cow_data = {
                "cow_code": top_cow_record['cow__cow_code'],
                "display_name": top_cow_record['cow__display_name'],
                "weekly_litres": str(top_cow_record['total']),
            }

        return Response({
            "as_of_date": today.isoformat(),
            "production": {
                "today_morning_litres": str(m_today),
                "today_evening_litres": str(e_today),
                "today_total_litres": str(today_total),
                "yesterday_total_litres": str(yest_total),
                "week_total_litres": str(week_total),
                "month_total_litres": str(month_total),
            },
            "herd": {
                "total_cows": total_cows,
                "producing_cows": producing_cows,
                "dry_cows": dry_cows,
                "sick_cows": sick_cows,
            },
            "finance": {
                "total_billed": str(total_billed),
                "total_paid": str(total_paid),
                "outstanding_balance": str(outstanding),
            },
            "top_cow": top_cow_data,
        })
