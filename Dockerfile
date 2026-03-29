# Use lightweight Node.js 20 on Alpine Linux (~50MB vs ~900MB for full image)
FROM node:20-alpine

# Set working directory inside the container
WORKDIR /app

# Copy package files first (Docker layer caching: only re-installs if deps changed)
COPY package*.json ./

# Install only production dependencies
RUN npm install --production

# Copy application source code
COPY src/ ./src/

# Expose the port the app listens on
EXPOSE 3000

# Command to start the app
CMD ["node", "src/index.js"]
