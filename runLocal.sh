#!/bin/sh
set -eu

cd "$(dirname "$0")"
printf '%s\n' 'Once the local server starts, open http://localhost:4173/ in your browser.' 'Press Ctrl+C to stop it.'
exec npm run preview
