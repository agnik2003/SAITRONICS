import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as analyticsService from '../services/adminAnalytics.service';
import { sendSuccess } from '../utils/apiResponse';

export async function getAdminCustomers(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const customers = await analyticsService.listCustomerDirectory(
    typeof req.query.search === 'string' ? req.query.search : undefined
  );
  sendSuccess(res, { customers });
}

export async function getAdminCustomerDetail(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const data = await analyticsService.getCustomerDetail(req.params.id);
  sendSuccess(res, data);
}

export async function getAdminReportsSummary(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const report = await analyticsService.getSalesAndStockReport();
  sendSuccess(res, report);
}

export async function exportSalesReportCsv(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const csv = await analyticsService.buildSalesReportCsv();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="saitronics-sales-report.csv"'
  );
  res.status(200).send(csv);
}

export async function exportStockReportCsv(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const csv = await analyticsService.buildStockReportCsv();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="saitronics-stock-report.csv"'
  );
  res.status(200).send(csv);
}
