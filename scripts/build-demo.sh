#!/bin/sh
set -eu
out=${1:-target/demo}
mkdir -p "$out"
cp src/main/resources/static/app.js src/main/resources/static/style.css "$out/"
cp demo/sandbox.js demo/tools.json "$out/"
sed 's/<body>/<body data-mode="demo">/' src/main/resources/static/index.html > "$out/index.html"
