#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
git archive --format=zip --output=../First-Commerce-Pi-Setup.zip HEAD player
zip -j ../First-Commerce-Pi-Setup.zip setup/{Start.cmd,Setup.ps1,Readme.txt}
unzip -t ../First-Commerce-Pi-Setup.zip
