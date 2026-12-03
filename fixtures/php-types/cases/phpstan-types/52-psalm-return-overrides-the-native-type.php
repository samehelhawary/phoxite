<?php

// @psalm-return overrides the native type

namespace Types;

/** @psalm-return Post */
function viaPsalm(): object { return anything(); }
viaPsalm()->/*|*/postOnly();
