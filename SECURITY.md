# Security and data privacy

## Personal data

The application is local-first. Learning sessions, answers, weak points, and scores are stored in the local `data/` directory and are ignored by Git. Automatic snapshots are stored in `backups/` and are also ignored.

Do not remove these ignore rules unless you intentionally want to version personal learning data in a private repository.

## Backups

The application keeps a current JSON snapshot and up to 30 daily snapshots. A complete export can be downloaded from the Data Vault page.

For protection against physical disk loss, keep an additional export on storage you control.

## Reporting a vulnerability

Please open a private security advisory in the GitHub repository instead of publishing sensitive details in a public issue.

