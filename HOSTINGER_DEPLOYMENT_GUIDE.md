# Hostinger Deployment Guide for Mubarak Pansar

This guide walks you through deploying the modernized **Mubarak Pansar** Node.js full-stack platform to Hostinger with **zero downtime**.

---

## Prerequisites
- Node.js version 18.x or 20.x LTS for the standard deployment. Node.js 24.7+ is required when enabling post-quantum order encryption.
- The project files from this directory.

---

## Method 1: Hostinger Web / Cloud Hosting (Using hPanel Node.js Selector)

1. **Upload Files**:
   - In Hostinger hPanel, open **File Manager**.
   - Navigate to your domain directory (e.g. `public_html` or domain root).
   - Upload all project files (`package.json`, `package-lock.json`, `server.js`, `seo.js`, `script.js`, `index.html`, `styles.css`, `banners/`, `images/`, `data/`).
   - *(Note: Do NOT upload `node_modules`. You will install them on the server.)*

2. **Configure Environment Variables (`.env`)**:
   - Create or upload a `.env` file in the root directory:
     ```env
     PORT=3000
     NODE_ENV=production
     SITE_URL=https://mubarakpansar.store
     JWT_SECRET=<generate-64-char-random-hex-secret>
     SUPER_ADMIN_EMAIL=<your-admin-email>
     SUPER_ADMIN_PASSWORD=<your-strong-admin-password>
     FIREBASE_PROJECT_ID=<your-firebase-project-id>
     FIREBASE_API_KEY=<your-firebase-api-key>
     PQ_ENCRYPTION_PRIVATE_KEY_B64=<server-only-ml-kem-768-private-key>
     PQ_ENCRYPTION_KEY_ID=primary
     PQ_ENCRYPTION_REQUIRED=true
     ```

   Generate the private key locally with `npm run generate:pq-key`. Copy only the printed `PQ_ENCRYPTION_PRIVATE_KEY_B64` value into the server environment; never commit it or send it to the browser.

3. **Enable Node.js Application in hPanel**:
   - In hPanel, search for **Node.js** or look under **Advanced** > **Node.js**.
   - Click **Create Application**.
   - Set:
     - **Node.js Version**: 24.7+ when post-quantum encryption is enabled; otherwise 18.x or 20.x
     - **Application mode**: Production
     - **Application root**: Path to your uploaded folder (e.g. `/home/u123456789/domains/mubarakpansar.store/public_html`)
     - **Application startup file**: `server.js`
   - Click **Create**.

4. **Install Dependencies & Start**:
   - In the Node.js application management screen, click **Run NPM Install** (or access Terminal via SSH and run `npm install --omit=dev`).
   - Click **Restart Application**.
   - Visit `https://mubarakpansar.store/health` to verify status (`{"status":"healthy"}`).

---

## Method 2: Hostinger VPS (Ubuntu + PM2 + Nginx)

1. **Clone or Copy Files** to `/var/www/mubarakpansar`.
2. **Install Dependencies**:
   ```bash
   cd /var/www/mubarakpansar
   npm install --omit=dev
   ```
3. **Start Process with PM2**:
   ```bash
   npm install -g pm2
   pm2 start server.js --name mubarak-pansar
   pm2 save
   pm2 startup
   ```
4. **Nginx Reverse Proxy Configuration**:
   ```nginx
   server {
       server_name mubarakpansar.store www.mubarakpansar.store;

       location / {
           proxy_pass http://127.0.0.1:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```
5. **Reload Nginx**:
   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   ```

---

## Google Search Console Verification

1. Once live, open [Google Search Console](https://search.google.com/search-console).
2. Go to **Sitemaps** on the left menu.
3. Submit `sitemap.xml` (the full URL is `https://mubarakpansar.store/sitemap.xml`).
4. Check that **356+ URLs** are discovered and indexed.
5. In **Page indexing**, click **Validate Fix** on the "Page with redirect" report.
