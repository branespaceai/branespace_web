"""Configure staging Registry reviewers and inspect uncertain publication receipts.

This operator CLI uses the existing Wrangler login. It never creates a braneID
account, stores a password, grants a role by email, or retries publication.
"""

import argparse
import json
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CONFIG = ROOT / "apps/registry/wrangler.jsonc"
ISSUER = "https://branespace-id-staging.ivansivak.workers.dev"


def literal(value):
    if not value or len(value) > 255 or any(ord(c) < 32 for c in value):
        raise ValueError("Invalid bounded identifier")
    return "'" + value.replace("'", "''") + "'"


def execute(sql):
    result = subprocess.run(
        [
            "node",
            str(ROOT / "node_modules/wrangler/bin/wrangler.js"),
            "d1",
            "execute",
            "REGISTRY_DB",
            "--remote",
            "--env",
            "staging",
            "--config",
            str(CONFIG),
            "--command",
            sql,
            "--json",
        ],
        cwd=ROOT,
        env=dict(
            os.environ,
            WRANGLER_SEND_METRICS="false",
            CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV="false",
        ),
        capture_output=True,
        text=True,
    )
    if result.returncode:
        raise RuntimeError(
            "Staging query failed. Inspect the D1 state before retrying a mutation."
        )
    return json.loads(result.stdout)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    invite = commands.add_parser("invite")
    invite.add_argument("email")
    mail = commands.add_parser("send-invitation")
    mail.add_argument("email")
    commands.add_parser("mail-status")
    bind = commands.add_parser("bind")
    bind.add_argument("email")
    bind.add_argument("--subject", required=True)
    revoke = commands.add_parser("revoke")
    revoke.add_argument("--subject", required=True)
    commands.add_parser("status")
    receipt = commands.add_parser("receipt")
    receipt.add_argument("--submission", required=True)
    args = parser.parse_args()
    configured = json.loads(CONFIG.read_text())["env"]["staging"]
    if (
        configured["name"] != "branespace-registry-staging"
        or configured["vars"]["REGISTRY_ID_ISSUER"] != ISSUER
    ):
        parser.error(
            "Staging identity configuration changed; review this operator tool before proceeding"
        )
    issuer = literal(ISSUER)
    if args.command == "invite":
        email = literal(args.email.lower())
        query = f"INSERT INTO registry_reviewer_invitations(email,issuer,state,created_at,updated_at) VALUES ({email},{issuer},'pending',strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(email) DO NOTHING; SELECT email,issuer,state,subject FROM registry_reviewer_invitations WHERE email={email};"
    elif args.command == "send-invitation":
        if configured["vars"].get("REGISTRY_EMAIL") != "enabled":
            parser.error("Staging email is not enabled")
        email = literal(args.email.lower())
        query = f"""INSERT OR IGNORE INTO registry_email_outbox(id,kind,issuer,recipient,invitation_created_at,state,created_at,updated_at)
          SELECT 'invitation:'||issuer||':'||email||':'||created_at,'invitation',issuer,email,created_at,'queued',unixepoch(),unixepoch()
          FROM registry_reviewer_invitations WHERE email={email} AND issuer={issuer} AND state='pending';
          SELECT kind,recipient,state,receipt FROM registry_email_outbox WHERE kind='invitation' AND recipient={email};"""
    elif args.command == "mail-status":
        query = "SELECT kind,recipient,state,receipt,created_at,updated_at FROM registry_email_outbox ORDER BY created_at DESC LIMIT 30;"
    elif args.command == "bind":
        email, subject = literal(args.email.lower()), literal(args.subject)
        # The operator explicitly identifies the subject after verifying the person's
        # braneID account. An active Registry session proves the issuer/subject exists.
        query = f"""INSERT INTO registry_reviewer_memberships(issuer,subject,state,revision,created_at)
          SELECT {issuer},{subject},'active',1,strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE EXISTS (SELECT 1 FROM registry_reviewer_invitations WHERE email={email} AND issuer={issuer} AND state='pending')
          AND EXISTS (SELECT 1 FROM registry_email_contacts WHERE issuer={issuer} AND subject={subject} AND email={email} AND expires_at>unixepoch())
          AND EXISTS (SELECT 1 FROM registry_app_sessions WHERE issuer={issuer} AND subject={subject} AND expires_at>unixepoch())
          ON CONFLICT(issuer,subject) DO UPDATE SET state='active',revision=registry_reviewer_memberships.revision+1;
          UPDATE registry_reviewer_invitations SET state='bound',subject={subject},updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE email={email} AND issuer={issuer} AND state='pending'
          AND EXISTS (SELECT 1 FROM registry_email_contacts WHERE issuer={issuer} AND subject={subject} AND email={email} AND expires_at>unixepoch())
          AND EXISTS (SELECT 1 FROM registry_app_sessions WHERE issuer={issuer} AND subject={subject} AND expires_at>unixepoch())
          AND EXISTS (SELECT 1 FROM registry_reviewer_memberships WHERE issuer={issuer} AND subject={subject} AND state='active');
          SELECT email,issuer,state,subject FROM registry_reviewer_invitations WHERE email={email};"""
    elif args.command == "revoke":
        subject = literal(args.subject)
        query = f"UPDATE registry_reviewer_memberships SET state='revoked',revision=revision+1 WHERE issuer={issuer} AND subject={subject}; SELECT issuer,subject,state,revision FROM registry_reviewer_memberships WHERE issuer={issuer} AND subject={subject};"
    elif args.command == "receipt":
        submission = literal(args.submission)
        query = f"SELECT s.id,s.state,s.revision,s.publication_generation,r.generation AS committed_generation,r.approval_sha256 FROM registry_submissions s LEFT JOIN registry_submission_publication_receipts r ON r.submission_id=s.id WHERE s.id={submission};"
    else:
        query = "SELECT email,issuer,state,subject FROM registry_reviewer_invitations; SELECT issuer,subject,state,revision FROM registry_reviewer_memberships;"
    print(json.dumps(execute(query), indent=2))


if __name__ == "__main__":
    main()
