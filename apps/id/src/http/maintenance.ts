// Runtime configuration belongs to the operator/platform, outside ID's database.
// Any present value closes admission, including a misspelled maintenance setting.
export function maintenanceResponse(value: string | undefined): Response | undefined {
  if (value === undefined) return undefined;
  return Response.json({ error: 'identity_maintenance' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}
