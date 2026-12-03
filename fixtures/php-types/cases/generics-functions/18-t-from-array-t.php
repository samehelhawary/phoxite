<?php

// T from array<T>

namespace Types;

/**
 * @template T
 * @param array<T> $xs
 * @return T
 */
function firstOf(array $xs): mixed { return $xs[0]; }
firstOf([new User()])->/*|*/userOnly();
