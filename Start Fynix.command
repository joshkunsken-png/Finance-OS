#!/bin/bash
# Fynix F.I.R.E launcher Ñ double-click to start the live price proxy
cd "$(dirname "$0")"

# Check if already running on port 3001
if lsof -ti:3001 > /dev/null 2>&1; then
  echo "? Proxy already running on port 3001"
else
  echo "Starting Fynix live price proxy..."
  node proxy.js &
  sleep 1
  if lsof -ti:3001 > /dev/null 2>&1; then
    echo "? Proxy started on http://localhost:3001"
  else
    echo "? Proxy failed to start Ñ check node is installed"
    read -p "Press Enter to close..."
    exit 1
  fi
fi

# Open the app in default browser
echo "Opening Fynix F.I.R.E..."
open index.html
echo ""
echo "Fynix is running. Close this window to stop the proxy."
echo ""

# Keep this window open so the proxy stays alive
wait