#!/bin/sh
# index.html, src içindeki üç parçanın birleşimidir
cd "$(dirname "$0")" && cat src/head.html src/world.js src/logic.js > index.html && echo "index.html hazir"
