<?php

// T from variadic T ...$xs

namespace Types;

/**
 * @template T
 * @param T ...$xs
 * @return T
 */
function pickOne(mixed ...$xs): mixed { return $xs[0]; }
pickOne(new Post(), new Post())->/*|*/postOnly();
