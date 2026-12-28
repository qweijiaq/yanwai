#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
exec src/build.sh app
