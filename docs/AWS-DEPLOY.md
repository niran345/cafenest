# Deploy CafeNest on AWS

Any region works. Pick the one nearest your café (for example `us-east-1`, `us-west-2`, `eu-west-2`, `ap-south-1`).

## 1. Web app (static): S3 + CloudFront
```bash
cd web && npm ci && npm run build
aws s3 mb s3://cafenest-web-<unique>
aws s3 sync dist/ s3://cafenest-web-<unique>/ --delete
# sw.js and config.js must never be cached:
aws s3 cp dist/sw.js s3://cafenest-web-<unique>/sw.js --cache-control no-cache
aws s3 cp dist/config.js s3://cafenest-web-<unique>/config.js --cache-control no-cache
```
Create a CloudFront distribution with the bucket as origin (Origin Access Control), default root `index.html`, and an ACM certificate for your domain, e.g. `order.yourcafe.com`. HTTPS is required.

## 2. Café server: ECS Fargate + EFS
```bash
cd backend
aws ecr create-repository --repository-name cafenest-api
docker build -t cafenest-api .
docker tag cafenest-api:latest <acct>.dkr.ecr.<region>.amazonaws.com/cafenest-api:latest
aws ecr get-login-password | docker login --username AWS --password-stdin <acct>.dkr.ecr.<region>.amazonaws.com
docker push <acct>.dkr.ecr.<region>.amazonaws.com/cafenest-api:latest
```
Service settings: port **8081**, health check `/api/health`, environment:
- `CAFENEST_API_KEY`: a long random secret (keep it in Secrets Manager)
- `CORS_ORIGINS`: your web URL, e.g. `https://order.yourcafe.com`
- `CAFENEST_DATA_DIR`: a persistent EFS path, e.g. `/data`

**Smaller and cheaper:** one `t4g.small` EC2 instance running `docker compose up -d` behind Caddy or an ALB for HTTPS.

## 3. Connect them
1. Edit `config.js` in the bucket: `window.CAFENEST_CONFIG = { apiUrl: "https://api.yourcafe.com" };`
2. In the staff app: **Settings → Server sync** (address + API key) and **Settings → Guest ordering** (`https://order.yourcafe.com`).
3. **Tables → 🖨 Print QR codes** and put them on the tables.

## Costs and hardening
- Typical café: about $10–30/month
- Turn on S3/EFS encryption, CloudWatch alarms on `/api/health` and AWS Backup for EFS
- Put AWS WAF in front of CloudFront/ALB if you expect heavy traffic

**AWS deployment add-on buyers:** reply to your Gumroad receipt with your AWS region, domain (or "no domain") and café name. It's done **within 7 days**, and support is included for life.
