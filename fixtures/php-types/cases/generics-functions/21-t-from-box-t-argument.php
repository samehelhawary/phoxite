<?php

// T from Box<T> argument

namespace Types;

/**
 * @template T
 * @param Box<T> $b
 * @return T
 */
function unbox(Box $b): mixed { return $b->get(); }
unbox(new Box(new Post()))->/*|*/postOnly();
