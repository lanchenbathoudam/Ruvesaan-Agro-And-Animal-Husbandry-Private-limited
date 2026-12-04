"""Report generation and PDF / Excel / CSV exports for DairyTrack (Phase 7)."""
import csv
import io
from datetime import timedelta
from decimal import Decimal
from django.http import HttpResponse
from django.utils import timezone
from django.db.models import Sum
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import permissions

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

from apps.production.models import MilkRecord
from apps.supply.models import SupplyRecord
from apps.finance.models import Payment
from apps.analytics.views import build_period_analytics, _parse_date


def _extract_report_filters(request):
    today = timezone.localdate()
    date_from = _parse_date(request.query_params.get('date_from'), today - timedelta(days=29))
    date_to = _parse_date(request.query_params.get('date_to'), today)
    cow_param = request.query_params.get('cow')
    cow_id = int(cow_param) if cow_param and cow_param.isdigit() else None
    session = request.query_params.get('session')
    if session not in ('MORNING', 'EVENING'):
        session = None
    period = request.query_params.get('period', 'daily').lower()
    if period not in ('daily', 'weekly', 'monthly', 'yearly'):
        period = 'daily'
    return date_from, date_to, cow_id, session, period


class ProductionCSVExportView(APIView):
    """
    GET /api/reports/production/csv/?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD&cow=&session=
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        date_from, date_to, cow_id, session, _ = _extract_report_filters(request)

        qs = MilkRecord.objects.select_related('cow', 'entered_by').filter(
            production_date__gte=date_from,
            production_date__lte=date_to,
        ).order_by('production_date', 'session', 'cow__cow_code')
        if cow_id:
            qs = qs.filter(cow_id=cow_id)
        if session:
            qs = qs.filter(session=session)

        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="dairytrack_production_{date_from}_{date_to}.csv"'

        writer = csv.writer(response)
        writer.writerow(['Record ID', 'Production Date', 'Session', 'Cow Code', 'Cow Name', 'Quantity (Litres)', 'Notes', 'Recorded By'])

        for r in qs:
            writer.writerow([
                r.id,
                r.production_date.isoformat(),
                r.session,
                r.cow.cow_code,
                r.cow.display_name,
                str(r.quantity_litres),
                r.notes,
                r.entered_by.username if r.entered_by else 'Barn Staff',
            ])

        return response


class SupplyCSVExportView(APIView):
    """
    GET /api/reports/supply/csv/?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        date_from, date_to, _, _, _ = _extract_report_filters(request)

        qs = SupplyRecord.objects.select_related('buyer', 'rate').filter(
            supply_date__gte=date_from,
            supply_date__lte=date_to,
        ).order_by('supply_date', 'session')

        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="dairytrack_supply_{date_from}_{date_to}.csv"'

        writer = csv.writer(response)
        writer.writerow(['Supply ID', 'Date', 'Session', 'Buyer Name', 'Quantity (Litres)', 'Rate Applied (INR/L)', 'Total Billed (INR)', 'Notes'])

        for s in qs:
            writer.writerow([
                s.id,
                s.supply_date.isoformat(),
                s.session,
                s.buyer.name,
                str(s.quantity_litres),
                str(s.rate_per_litre_applied),
                str(s.total_amount),
                s.notes,
            ])

        return response


class PeriodicSummaryReportView(APIView):
    """
    GET /api/reports/summary/?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD&cow=&session=
    Uses exact same aggregation engine as analytics screens.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        date_from, date_to, cow_id, session, period = _extract_report_filters(request)
        analytics = build_period_analytics(period, date_from, date_to, cow_id=cow_id, session_filter=session)

        supp_qs = SupplyRecord.objects.filter(supply_date__gte=date_from, supply_date__lte=date_to)
        pay_qs = Payment.objects.filter(payment_date__gte=date_from, payment_date__lte=date_to)

        total_produced = Decimal(analytics['summary']['total_litres'])
        total_supplied = supp_qs.aggregate(Sum('quantity_litres'))['quantity_litres__sum'] or Decimal('0.00')
        total_billed = supp_qs.aggregate(Sum('total_amount'))['total_amount__sum'] or Decimal('0.00')
        total_paid = pay_qs.aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')

        return Response({
            "period": {"date_from": date_from.isoformat(), "date_to": date_to.isoformat()},
            "is_incomplete_period": analytics['is_incomplete_period'],
            "incomplete_reasons": analytics['incomplete_reasons'],
            "production": analytics['summary'],
            "wholesale": {
                "total_supplied_litres": f"{total_supplied:.2f}",
                "retained_litres": f"{max(Decimal('0.00'), total_produced - total_supplied):.2f}",
                "total_billed_inr": f"{total_billed:.2f}",
                "total_received_inr": f"{total_paid:.2f}",
                "period_net_receivable_inr": f"{(total_billed - total_paid):.2f}",
            },
        })


class ProductionPDFReportView(APIView):
    """
    GET /api/reports/pdf/?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD&cow=&session=&period=
    Generates formal DairyTrack PDF report using ReportLab with exact filter & permission parity.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        date_from, date_to, cow_id, session, period = _extract_report_filters(request)
        analytics = build_period_analytics(period, date_from, date_to, cow_id=cow_id, session_filter=session)

        supp_qs = SupplyRecord.objects.filter(supply_date__gte=date_from, supply_date__lte=date_to)
        pay_qs = Payment.objects.filter(payment_date__gte=date_from, payment_date__lte=date_to)
        total_supplied = supp_qs.aggregate(Sum('quantity_litres'))['quantity_litres__sum'] or Decimal('0.00')
        total_billed = supp_qs.aggregate(Sum('total_amount'))['total_amount__sum'] or Decimal('0.00')
        total_paid = pay_qs.aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, title="DairyTrack Production & Financial Report")
        styles = getSampleStyleSheet()
        elements = []

        elements.append(Paragraph("<b>DAIRYTRACK — Operational & Financial Report</b>", styles['Title']))
        elements.append(Paragraph(
            f"Period: {date_from.isoformat()} to {date_to.isoformat()} | Grouping: {period.title()} | "
            f"Generated by: {request.user.username} ({request.user.role})",
            styles['Normal']
        ))
        if analytics['is_incomplete_period']:
            elements.append(Spacer(1, 6))
            elements.append(Paragraph(
                f"<b>[Incomplete Period Notice]:</b> {'; '.join(analytics['incomplete_reasons'])}",
                styles['Normal']
            ))

        elements.append(Spacer(1, 14))
        s = analytics['summary']
        kpi_rows = [
            ["Metric", "Value"],
            ["Total Milk Produced", f"{s['total_litres']} L"],
            ["Morning / Evening Split", f"{s['morning_litres']} L ({s['morning_pct']}%) / {s['evening_litres']} L ({s['evening_pct']}%)"],
            ["Producing Cows / Avg per Cow", f"{s['producing_cows_count']} cows / {s['avg_per_producing_cow']} L"],
            ["Highest Day / Lowest Day", f"{s['highest_day']['date']} ({s['highest_day']['total_litres']} L)" if s['highest_day'] else "N/A"],
            ["Lowest Recorded Day", f"{s['lowest_day']['date']} ({s['lowest_day']['total_litres']} L)" if s['lowest_day'] else "N/A"],
            ["Wholesale Supplied / Billed", f"{total_supplied:.2f} L / INR {total_billed:.2f}"],
            ["Payments Received", f"INR {total_paid:.2f}"],
        ]
        kpi_table = Table(kpi_rows, colWidths=[220, 280])
        kpi_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#065f46')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.whitesmoke, colors.white]),
            ('PADDING', (0, 0), (-1, -1), 6),
        ]))
        elements.append(kpi_table)

        elements.append(Spacer(1, 16))
        elements.append(Paragraph("<b>Cow Productivity Breakdown</b>", styles['Heading2']))
        cow_rows = [["Rank", "Cow Code", "Name", "Status", "Morning (L)", "Evening (L)", "Total (L)"]]
        for c in analytics['cow_performance']:
            cow_rows.append([
                str(c['rank']),
                c['cow_code'],
                c['display_name'],
                c['status'],
                c['morning_litres'],
                c['evening_litres'],
                c['total_litres'],
            ])
        cow_table = Table(cow_rows, colWidths=[35, 70, 95, 65, 75, 75, 85])
        cow_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0f172a')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 8),
            ('GRID', (0, 0), (-1, -1), 0.4, colors.lightgrey),
            ('PADDING', (0, 0), (-1, -1), 4),
        ]))
        elements.append(cow_table)

        doc.build(elements)
        pdf_bytes = buffer.getvalue()
        buffer.close()

        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="dairytrack_report_{date_from}_{date_to}.pdf"'
        return response


class ProductionExcelReportView(APIView):
    """
    GET /api/reports/excel/?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD&cow=&session=&period=
    Generates multi-sheet OpenPyXL .xlsx workbook matching screen filters & permissions.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        date_from, date_to, cow_id, session, period = _extract_report_filters(request)
        analytics = build_period_analytics(period, date_from, date_to, cow_id=cow_id, session_filter=session)

        wb = Workbook()
        header_fill = PatternFill(start_color="065F46", end_color="065F46", fill_type="solid")
        header_font = Font(bold=True, color="FFFFFF")

        # Sheet 1: Summary
        ws_sum = wb.active
        ws_sum.title = "Summary"
        ws_sum.append(["DairyTrack Operational & Analytics Report"])
        ws_sum.append(["Date From", date_from.isoformat(), "Date To", date_to.isoformat()])
        ws_sum.append(["Period Grouping", period.upper(), "Incomplete Period", "YES" if analytics['is_incomplete_period'] else "NO"])
        if analytics['incomplete_reasons']:
            ws_sum.append(["Incomplete Reasons", "; ".join(analytics['incomplete_reasons'])])
        ws_sum.append([])
        ws_sum.append(["Metric", "Value"])
        for cell in ws_sum[ws_sum.max_row]:
            cell.fill = header_fill
            cell.font = header_font

        s = analytics['summary']
        ws_sum.append(["Total Produced (L)", float(s['total_litres'])])
        ws_sum.append(["Morning Total (L)", float(s['morning_litres'])])
        ws_sum.append(["Evening Total (L)", float(s['evening_litres'])])
        ws_sum.append(["Producing Cows", s['producing_cows_count']])
        ws_sum.append(["Average per Producing Cow (L)", float(s['avg_per_producing_cow'])])
        ws_sum.append(["Previous Period Total (L)", float(s['previous_period_litres'])])
        ws_sum.append(["Period-over-Period Change (%)", s['period_change_pct'] or "N/A"])

        # Sheet 2: Cow Performance
        ws_cow = wb.create_sheet("Cow Performance")
        ws_cow.append(["Rank", "Cow Code", "Name", "Breed", "Status", "Morning (L)", "Evening (L)", "Total (L)", "Session Avg (L)", "Recorded Sessions"])
        for cell in ws_cow[1]:
            cell.fill = header_fill
            cell.font = header_font
        for c in analytics['cow_performance']:
            ws_cow.append([
                c['rank'], c['cow_code'], c['display_name'], c['breed'], c['status'],
                float(c['morning_litres']), float(c['evening_litres']), float(c['total_litres']),
                float(c['avg_per_session']), c['recorded_sessions'],
            ])

        # Sheet 3: Detailed Production Records
        ws_rec = wb.create_sheet("Production Records")
        ws_rec.append(["Record ID", "Date", "Session", "Cow Code", "Cow Name", "Quantity (L)", "Notes"])
        for cell in ws_rec[1]:
            cell.fill = header_fill
            cell.font = header_font
        rec_qs = MilkRecord.objects.select_related('cow').filter(
            production_date__gte=date_from,
            production_date__lte=date_to,
        ).order_by('production_date', 'session', 'cow__cow_code')
        if cow_id:
            rec_qs = rec_qs.filter(cow_id=cow_id)
        if session:
            rec_qs = rec_qs.filter(session=session)
        for r in rec_qs:
            ws_rec.append([r.id, r.production_date.isoformat(), r.session, r.cow.cow_code, r.cow.display_name, float(r.quantity_litres), r.notes])

        # Sheet 4: Wholesale Supply
        ws_sup = wb.create_sheet("Wholesale Supply")
        ws_sup.append(["Supply ID", "Date", "Session", "Buyer", "Quantity (L)", "Rate Applied (INR/L)", "Total Amount (INR)"])
        for cell in ws_sup[1]:
            cell.fill = header_fill
            cell.font = header_font
        for sup in SupplyRecord.objects.select_related('buyer').filter(supply_date__gte=date_from, supply_date__lte=date_to).order_by('supply_date'):
            ws_sup.append([sup.id, sup.supply_date.isoformat(), sup.session, sup.buyer.name, float(sup.quantity_litres), float(sup.rate_per_litre_applied), float(sup.total_amount)])

        out = io.BytesIO()
        wb.save(out)
        excel_bytes = out.getvalue()
        out.close()

        response = HttpResponse(
            excel_bytes,
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        response['Content-Disposition'] = f'attachment; filename="dairytrack_workbook_{date_from}_{date_to}.xlsx"'
        return response
