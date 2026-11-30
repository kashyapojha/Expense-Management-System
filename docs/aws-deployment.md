# AWS EC2 deployment

## Architecture

The GitHub Actions `deploy-aws` job connects over SSH to one EC2 instance and
runs the Docker image tagged with the commit SHA. The `expense-app` container
publishes port 4000 as host port 80, reads runtime settings from
`/opt/expense/app.env`, and stores SQLite data in the persistent Docker volume
`expense-data` mounted at `/data`. The health endpoint is served over plain
HTTP at `http://<EC2_HOST>/api/health`.

Configure the instance security group to allow inbound TCP port 80 and SSH
(TCP port 22). Restrict port 22 to the administrator's IP range where possible.
The GitHub Actions `production` environment must have access to the EC2
deployment secrets described in the README.

## One-time server setup

These commands assume a supported Ubuntu EC2 instance. Connect as the account
that will be configured as `EC2_USER`.

Install Docker Engine:

```sh
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
```

Log out and reconnect so the Docker group membership takes effect. Create the
runtime environment file; the Docker CLI user needs read access to it:

```sh
sudo install -d -m 0750 -o "$USER" -g "$USER" /opt/expense
umask 077
printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)" > /opt/expense/app.env
chmod 600 /opt/expense/app.env
```

Set the EC2 host, SSH user, and matching private key in the GitHub Actions
secrets. The instance must be able to pull the published DockerHub image.

## Manual rollback

Find the previous commit-tagged image available on the instance:

```sh
docker image ls --format '{{.Repository}}:{{.Tag}}'
```

Set `PREVIOUS_IMAGE` to that image's full DockerHub repository and commit tag,
then replace the running container while preserving the database volume and
environment file:

```sh
PREVIOUS_IMAGE=your-dockerhub-username/expense-management-system:previous-commit-sha
docker rm -f expense-app || true
docker run -d --name expense-app --restart unless-stopped -p 80:4000 \
  --env-file /opt/expense/app.env -v expense-data:/data "$PREVIOUS_IMAGE"
```

## Not built yet

- HTTPS
- Elastic IP
- ECS Fargate
- RDS PostgreSQL
- Secrets Manager
- SSM instead of open SSH
- Automated tests in CI
