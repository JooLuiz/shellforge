#!/bin/sh
# Copyright (C) 2026 João Luiz de Castro
# Licensed under the Elastic License 2.0; see the LICENSE file.
# SPDX-License-Identifier: Elastic-2.0
#
# Role: Runs Node with the given arguments, mirroring shellforge-node.cmd: the bundled
#   ../nodejs/bin/node when it exists, else node from PATH. exec keeps the PID and the exit code.

DIR="$(cd "$(dirname "$0")" && pwd)"
NODE_BIN=node
if [ -x "$DIR/../nodejs/bin/node" ]; then
  NODE_BIN="$DIR/../nodejs/bin/node"
fi

exec "$NODE_BIN" "$@"
