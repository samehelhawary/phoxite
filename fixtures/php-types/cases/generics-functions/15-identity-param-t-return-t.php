<?php

// identity: @param T, @return T

namespace Types;

/**
 * @template T
 * @param T $x
 * @return T
 */
function id(mixed $x): mixed { return $x; }
id(new User())->/*|*/userOnly();
