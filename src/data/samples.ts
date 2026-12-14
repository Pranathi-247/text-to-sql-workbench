import type { SamplePreset } from '../types/sql';

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'unstructured-orders',
    title: 'Customer Orders Prose',
    formatLabel: 'Unstructured Text',
    tableName: 'customer_orders',
    recommendedMode: 'ai',
    text: `Order #1042 was placed by Maya Patel on 2026-11-04 for 3 Pro Studio Monitors ($420 each, total $1,260). Status is shipped via FedEx.
Order #1043 from Liam O'Connor on 2026-11-05 includes 1 Ergonomic Desk Chair at $549.00. Payment cleared, awaiting warehouse pickup.
On November 6, 2026, Sofia Lindqvist ordered 2 Mechanical Keyboards ($165 each, $330 total). Marked delivered and paid.
Order #1045 by Marcus Reed on 2026-11-07 for 4 USB-C Docks ($89.50 each, total $358.00) was refunded due to duplicate checkout.`,
  },
  {
    id: 'incident-notes',
    title: 'Server Incident Log',
    formatLabel: 'Freeform Notes',
    tableName: 'incident_reports',
    recommendedMode: 'ai',
    text: `INC-901 | 2026-12-01 09:14 | us-east-1 checkout-api experienced 502 spikes for 18 minutes. Severity High. Root cause: connection pool exhaustion. Assigned to Elena Rostova. Resolved.
INC-902 | 2026-12-03 14:40 | eu-west-1 billing-worker delayed invoice emails by 42 minutes. Severity Medium. Root cause: Redis memory eviction. Assigned to Devon Brooks. Resolved.
INC-903 | 2026-12-09 22:05 | ap-northeast-1 media-cdn cache hit ratio dropped to 61% for 11 minutes. Severity Low. Root cause: TTL misconfiguration. Assigned to Kenji Takahashi. Monitoring.`,
  },
  {
    id: 'saas-ledger-csv',
    title: 'SaaS Revenue Ledger',
    formatLabel: 'CSV',
    tableName: 'subscription_invoices',
    recommendedMode: 'auto',
    text: `invoice_id,account_name,plan_tier,seats,mrr_usd,billing_date,paid
INV-401,Northwind Logistics,Enterprise,45,2250.00,2026-12-01,true
INV-402,Kestrel Robotics,Growth,18,720.00,2026-12-02,true
INV-403,Boreal Health,Enterprise,60,3000.00,2026-12-03,false
INV-404,Vanguard Media,Starter,6,180.00,2026-12-04,true
INV-405,Halcyon Bio,Growth,24,960.00,2026-12-05,true
INV-406,Cinder Studio,Starter,9,270.00,2026-12-06,false`,
  },
  {
    id: 'api-markdown',
    title: 'API Route Inventory',
    formatLabel: 'Markdown Table',
    tableName: 'api_endpoints',
    recommendedMode: 'auto',
    text: `| endpoint | method | avg_latency_ms | auth_required | owner_team |
| --- | --- | --- | --- | --- |
| /v1/orders | POST | 142 | true | Commerce |
| /v1/orders/{id} | GET | 38 | true | Commerce |
| /v1/catalog/search | GET | 64 | false | Discovery |
| /v1/invoices/export | POST | 410 | true | Billing |
| /v1/health | GET | 6 | false | Platform |`,
  },
  {
    id: 'team-kv',
    title: 'Engineering Roster',
    formatLabel: 'Key-Value Blocks',
    tableName: 'team_directory',
    recommendedMode: 'auto',
    text: `Name: Priya Nair
Role: Staff Data Engineer
Department: Platform
Location: Seattle
Years: 7

Name: Jonas Weber
Role: Product Designer
Department: Design Systems
Location: Berlin
Years: 5

Name: Hannah Kim
Role: Backend Engineer
Department: Billing
Location: Toronto
Years: 4

Name: Mateo Alvarez
Role: Security Architect
Department: Infrastructure
Location: Austin
Years: 9`,
  },
];
