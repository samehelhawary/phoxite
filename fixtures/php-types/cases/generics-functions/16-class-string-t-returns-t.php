<?php

// class-string<T> returns T

namespace Types;

/**
 * @template T of object
 * @param class-string<T> $class
 * @return T
 */
function instance(string $class): object { return new $class(); }
instance(Post::class)->/*|*/postOnly();
