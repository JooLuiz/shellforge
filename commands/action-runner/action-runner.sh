#!/usr/bin/env bash
# Copyright (C) 2026 João Luiz de Castro
# Licensed under the Elastic License 2.0; see the LICENSE file.
# SPDX-License-Identifier: Elastic-2.0
#
# Role: Linux launcher for the action runner, mirroring action-runner.bat: turns
#   -a / --action <name> (any casing) into --action=<name>, requires an action, then runs
#   action-runner.js through utils/shellforge-node.sh. exec keeps the PID and the exit code.

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR" || exit 1

has_action=""
args=()

require_action_value() {
  if [ -z "$2" ]; then
    echo "[ERROR] - [Action Runner] - The parameter $1 requires an action name."
    exit 1
  fi
}

while [ $# -gt 0 ]; do
  # Like "if /I" in the .bat, -a and --action match in any casing.
  shopt -s nocasematch
  case "$1" in
    -a) option_name="-a" ;;
    --action) option_name="--action" ;;
    *) option_name="" ;;
  esac
  shopt -u nocasematch

  if [ -n "$option_name" ]; then
    require_action_value "$option_name" "${2:-}"
    has_action=1
    args+=("--action=$2")
    shift 2
    continue
  fi

  # Like findstr /B in the .bat, the --action= / action= prefix check is case-sensitive.
  if [[ "$1" == --action=* || "$1" == action=* ]]; then
    has_action=1
  fi
  args+=("$1")
  shift
done

if [ -z "$has_action" ]; then
  echo "[ERROR] - [Action Runner] - Missing the mandatory parameter --action or -a."
  exit 1
fi

exec "$DIR/../../utils/shellforge-node.sh" "$DIR/action-runner.js" "${args[@]}"
