<?php

// closure return inferred from body

namespace Types;

$g = function () { return new Post(); };
$g()->/*|*/postOnly();
