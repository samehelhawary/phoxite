<?php

// @phpstan-return overrides the native type

namespace Types;

/** @phpstan-return User */
function viaPhpstan(): object { return anything(); }
viaPhpstan()->/*|*/userOnly();
