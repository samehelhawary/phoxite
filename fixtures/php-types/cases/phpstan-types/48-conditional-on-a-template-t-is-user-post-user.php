<?php

// conditional on a template: (T is User ? Post : User)
// absent: userOnly

namespace Types;

/**
 * @template T
 * @param T $x
 * @return (T is User ? Post : User)
 */
function flip(mixed $x): object { return anything(); }
flip(new User())->/*|*/postOnly();
