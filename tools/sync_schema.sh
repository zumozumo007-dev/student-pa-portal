#!/bin/sh
# Copies schema.js into the Apps Script project folder after it changes.
cd "$(dirname "$0")/.." && cp schema.js apps-script/Schema.gs && echo "apps-script/Schema.gs updated"
