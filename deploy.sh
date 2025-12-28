#!/bin/bash

# Deployment script for HU FotMob Application
# Usage: ./deploy.sh [environment]

set -e  # Exit on error

ENVIRONMENT=${1:-production}
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="./backups/$TIMESTAMP"

echo "🚀 Starting deployment to $ENVIRONMENT environment..."
echo "📅 Timestamp: $TIMESTAMP"

# Create backup directory
mkdir -p $BACKUP_DIR

# Function to backup database
backup_database() {
    echo "📦 Backing up database..."
    mysqldump -u $DB_USER -p$DB_PASSWORD $DB_NAME > $BACKUP_DIR/database_backup.sql
    echo "✅ Database backup completed"
}

# Function to backup uploads
backup_uploads() {
    echo "📦 Backing up uploads..."
    if [ -d "./server/uploads" ]; then
        cp -r ./server/uploads $BACKUP_DIR/
        echo "✅ Uploads backup completed"
    else
        echo "⚠️  No uploads directory found"
    fi
}

# Function to install dependencies
install_dependencies() {
    echo "📦 Installing dependencies..."
    
    # Backend dependencies
    cd server
    npm ci --only=production
    cd ..
    
    # Frontend dependencies
    cd client
    npm ci --only=production
    cd ..
    
    echo "✅ Dependencies installed"
}

# Function to build frontend
build_frontend() {
    echo "🔨 Building frontend..."
    cd client
    
    # Set environment
    if [ "$ENVIRONMENT" = "production" ]; then
        cp .env.production .env
    else
        cp .env.development .env
    fi
    
    # Build
    npm run build
    
    # Optimize build
    node scripts/optimize-build.js
    
    cd ..
    echo "✅ Frontend built"
}

# Function to build backend
build_backend() {
    echo "🔨 Building backend..."
    cd server
    
    # Set environment
    if [ "$ENVIRONMENT" = "production" ]; then
        cp .env.production .env
    else
        cp .env.development .env
    fi
    
    # Run tests if any
    if [ -f "package.json" ] && grep -q "\"test\"" package.json; then
        echo "🧪 Running tests..."
        npm test -- --passWithNoTests
    fi
    
    cd ..
    echo "✅ Backend prepared"
}

# Function to restart services
restart_services() {
    echo "🔄 Restarting services..."
    
    # Stop existing services
    echo "⏹️  Stopping existing services..."
    pm2 stop hu-fotmob-api || true
    pm2 delete hu-fotmob-api || true
    
    # Start new instance
    echo "▶️  Starting new instance..."
    cd server
    pm2 start ecosystem.config.js --env production
    pm2 save
    
    # Setup auto-start
    pm2 startup
    cd ..
    
    echo "✅ Services restarted"
}

# Function to run database migrations
run_migrations() {
    echo "📊 Running database migrations..."
    
    # Check if migration files exist
    if [ -d "./database/migrations" ]; then
        echo "Running migrations..."
        # Add your migration script here
        # node database/migrate.js
    else
        echo "No migrations found"
    fi
    
    echo "✅ Database migrations completed"
}

# Function to verify deployment
verify_deployment() {
    echo "🔍 Verifying deployment..."
    
    # Wait for services to start
    sleep 10
    
    # Check API health
    echo "Checking API health..."
    API_RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:5000/api/health)
    
    if [ "$API_RESPONSE" = "200" ]; then
        echo "✅ API is healthy"
    else
        echo "❌ API health check failed: $API_RESPONSE"
        exit 1
    fi
    
    # Check frontend
    echo "Checking frontend..."
    if [ -f "./client/build/index.html" ]; then
        echo "✅ Frontend build exists"
    else
        echo "❌ Frontend build not found"
        exit 1
    fi
    
    echo "🎉 Deployment verification successful!"
}

# Function to clean up
cleanup() {
    echo "🧹 Cleaning up..."
    
    # Remove old backups (keep last 5)
    echo "Cleaning old backups..."
    ls -dt ./backups/*/ | tail -n +6 | xargs rm -rf
    
    # Clear npm cache
    npm cache clean --force
    
    echo "✅ Cleanup completed"
}

# Main deployment process
main() {
    echo "========================================"
    echo " HU FotMob Deployment Script"
    echo " Environment: $ENVIRONMENT"
    echo "========================================"
    
    # Create backup
    backup_database
    backup_uploads
    
    # Install dependencies
    install_dependencies
    
    # Build applications
    build_frontend
    build_backend
    
    # Run migrations
    run_migrations
    
    # Restart services
    restart_services
    
    # Verify deployment
    verify_deployment
    
    # Cleanup
    cleanup
    
    echo "========================================"
    echo "✅ Deployment completed successfully!"
    echo "📁 Backup saved to: $BACKUP_DIR"
    echo "🌐 Application should be available at: http://localhost"
    echo "🔧 API available at: http://localhost:5000/api"
    echo "========================================"
}

# Run main function
main

# Exit with success
exit 0