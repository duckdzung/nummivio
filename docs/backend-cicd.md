# Backend CI/CD

For the same-origin web release on this VM, see [Web CI/CD](web-cicd.md).

GitHub Actions runs the backend and mobile gates on pushes and pull requests.
Pushes to `main` that change `backend/`, the deployment script, or `ci.yml`
automatically deploy the exact JAR that passed Maven verification after both
gates pass. Other pushes and pull requests only run CI. To retry a release,
run **CI** on `main` with **Deploy the verified backend to the Azure VM** checked.

```text
Backend change on main → backend and mobile checks pass → tested JAR
  → private GitHub Actions artifact → SHA-256 verified on VM
  → replace JAR → restart nummivio.service → local and public readiness
```

The workflow uses Azure Managed Run Command with GitHub OIDC. The VM downloads
the artifact using the deploy job's short-lived, read-only GitHub token, passed
as a protected parameter. The VM keeps its systemd, PostgreSQL and Caddy
configuration. No SSH, Azure Storage account, or long-lived token is required.
The workflow does not take a database backup. Downloads or checksum failures
leave the installed JAR and running service intact. Deploys are serialized, and
queued runs whose backend inputs have since changed on `main` are rejected.

## Set up before merging

1. Protect `main` so only reviewed changes can modify the workflow, deploy script,
   or backend. Create the GitHub environment `backend-production` and restrict
   its deployment branches to `main`. Leave required reviewers off for automatic
   delivery; review happens before merging.
2. Configure an Azure federated credential with issuer
   `https://token.actions.githubusercontent.com`, audience
   `api://AzureADTokenExchange`, and the repository's immutable subject
   `repo:duckdzung@100323976/nummivio@1510502177:environment:backend-production`.
   Give this identity
   an Azure role scoped to the production VM with
    `Microsoft.Compute/virtualMachines/read`,
    `Microsoft.Compute/virtualMachines/runCommands/read` and
    `Microsoft.Compute/virtualMachines/runCommands/write`. Run Command can run
    scripts as root on that VM. Do not assign subscription-wide Contributor.
3. Verify that the Linux Azure VM agent is 2.4.0.2 or newer and that the VM can
   reach GitHub's API and artifact download endpoint over HTTPS. The workflow
   creates or updates the `nummivio-backend-deploy` Managed Run Command on this VM.

Set these variables on the `backend-production` environment:

| Variable | Value |
| --- | --- |
| `AZURE_CLIENT_ID` | Client ID of the federated Azure identity |
| `AZURE_TENANT_ID` | Azure tenant ID |
| `AZURE_SUBSCRIPTION_ID` | Azure subscription ID |
| `BACKEND_AZURE_VM_ID` | Full Azure resource ID for `nummivio-vm` |

## Verify and recover

The workflow reports the deployment attempt once Azure confirms the script
exited successfully and systemd reports readiness. It then checks the public
HTTPS readiness endpoint. GitHub retains each tested JAR for seven days.

If startup or HTTPS readiness fails after the swap, inspect `nummivio.service`
and Flyway before rolling back. If the previous backend is compatible with
the current schema, revert the release change on `main` so CI builds, verifies
and deploys it. A code rollback does not undo a database migration.
