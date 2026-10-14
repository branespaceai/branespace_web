export interface EnrollmentSql {
  one<T>(sql: string, values: (string | number | null)[]): Promise<T | null>;
}
export class EnrollmentStore {
  private readonly sql: EnrollmentSql;
  constructor(sql: EnrollmentSql) {
    this.sql = sql;
  }
  async admit(keys: { key: string; seconds: number; max: number }[]) {
    const current = Math.floor(Date.now() / 1000);
    for (const item of keys) {
      const window = Math.floor(current / item.seconds) * item.seconds;
      const row = await this.sql.one<{ count: number }>(
        `INSERT INTO id_email_limits(key,window_start,count,expires_at) VALUES ($1,$2,1,$3)
        ON CONFLICT(key,window_start) DO UPDATE SET count=id_email_limits.count+1 RETURNING count`,
        [item.key, window, window + item.seconds * 2],
      );
      if (!row || row.count > item.max) return false;
    }
    return true;
  }
  async begin(purpose: string, userId: string) {
    const id = crypto.randomUUID();
    await this.sql.one(
      "INSERT INTO id_email_deliveries(id,purpose,user_id,state,created_at,updated_at) VALUES ($1,$2,$3,'sending',$4,$4) RETURNING id",
      [id, purpose, userId, Math.floor(Date.now() / 1000)],
    );
    return id;
  }
  async finish(id: string, state: string, receipt: string) {
    await this.sql.one(
      "UPDATE id_email_deliveries SET state=$1,receipt=$2,updated_at=$3 WHERE id=$4 AND state='sending' RETURNING id",
      [state, receipt, Math.floor(Date.now() / 1000), id],
    );
  }
  async clean() {
    const now = Math.floor(Date.now() / 1000);
    await this.sql.one('DELETE FROM id_email_limits WHERE expires_at<$1 RETURNING key', [now]);
    await this.sql.one(
      "UPDATE id_email_deliveries SET state='outcome_unknown',receipt='interrupted',updated_at=$1 WHERE state='sending' AND created_at<$2 RETURNING id",
      [now, now - 300],
    );
    await this.sql.one('DELETE FROM id_email_deliveries WHERE created_at<$1 RETURNING id', [
      now - 30 * 86400,
    ]);
  }
}
