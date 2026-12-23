#!/bin/bash

set -e

echo "Patching NPM registry to point to public NPM registry"

git grep -rl 'https://npm.pkg.github.com' packages/ > affected_files.txt

echo "These files will be affected"
cat affected_files.txt

if [ "$(uname)" == "Darwin" ]; then
  # macOS
  cat affected_files.txt | xargs sed -i '' 's,https://npm.pkg.github.com,https://registry.npmjs.org,g'
else
  # Linux
  cat affected_files.txt | xargs sed -i 's,https://npm.pkg.github.com,https://registry.npmjs.org,g'
fi

echo "Publishing packages"

for package in `ls packages`; do
  PACKAGE_PATH=packages/$package
  pushd $PACKAGE_PATH

  # lerna versions packages independently, so a release only bumps the packages that changed;
  # npm refuses to publish a version twice, which would stop the loop before the bumped ones
  NAME_VERSION="$(node -p "const p = require('./package.json'); p.name + '@' + p.version")"
  if [ -n "$(npm view "$NAME_VERSION" version --registry https://registry.npmjs.org 2>/dev/null || true)" ]; then
    echo "$NAME_VERSION is already on npm, skipping"
  else
    yarn publish --access public
  fi

  popd
done