#!/usr/bin/env bash
set -euo pipefail

# mCards Starter — Project Setup
# Usage: ./scripts/setup.sh [project-name]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_DIR"

# --- Project name ---
if [ -n "${1:-}" ]; then
  PROJECT_NAME="$1"
else
  # Default to directory name
  PROJECT_NAME="$(basename "$PROJECT_DIR")"
  read -rp "Project name [$PROJECT_NAME]: " input
  PROJECT_NAME="${input:-$PROJECT_NAME}"
fi

echo "Setting up: $PROJECT_NAME"

# --- Update package.json name ---
sed -i "s/\"name\": \"mcards-starter\"/\"name\": \"$PROJECT_NAME\"/" package.json
echo "  Updated package.json name"

# --- Create .env.local from example ---
if [ ! -f .env.local ]; then
  cp .env.local.example .env.local
  echo "  Created .env.local from template — edit it with your credentials"
else
  echo "  .env.local already exists, skipping"
fi

# --- Install dependencies ---
echo "  Installing dependencies..."
npm install --silent

# --- Reset git history ---
rm -rf .git
git init --quiet
git branch -M main
git add -A
git commit -m "Initial commit from mcards-starter" --quiet

echo ""
echo "Done! Next steps:"
echo "  1. Edit .env.local with your credentials"
echo "  2. npm run db:push"
echo "  3. npm run dev"
