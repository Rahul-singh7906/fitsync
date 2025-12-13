# ============================================
# FetchLink Dockerfile
# This builds a container with:
# - Node.js 20 (for Next.js)
# - Python 3 + instagrapi (for DM fetching)
# - Chromium browser (for Puppeteer automation)
# ============================================

# Start with Node.js 20 on Debian (slim version)
FROM node:20-slim

# Set working directory inside container
WORKDIR /app

# ============================================
# STEP 1: Install system dependencies
# - Chromium: headless browser for Puppeteer
# - Python3: for instagrapi DM fetching
# - Other libs: required by Chrome to run
# ============================================
RUN apt-get update && apt-get install -y \
    chromium \
    python3 \
    python3-pip \
    python3-venv \
    fonts-liberation \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libx11-xcb1 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libxshmfence1 \
    xdg-utils \
    --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# ============================================
# STEP 2: Tell Puppeteer to use system Chromium
# (instead of downloading its own)
# ============================================
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# ============================================
# STEP 3: Install Python packages
# - instagrapi: Instagram API for DM access
# ============================================
RUN pip3 install --break-system-packages instagrapi

# ============================================
# STEP 4: Copy package files and install Node dependencies
# (We copy these first to leverage Docker caching)
# ============================================
COPY package*.json ./
RUN npm install

# ============================================
# STEP 5: Copy all project files
# ============================================
COPY . .

# ============================================
# STEP 6: Build the Next.js app for production
# ============================================
RUN npm run build

# ============================================
# STEP 7: Expose port 3000 (where Next.js runs)
# ============================================
EXPOSE 3000

# ============================================
# STEP 8: Start the app
# ============================================
CMD ["npm", "run", "start"]
