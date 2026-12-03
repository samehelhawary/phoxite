<?php

// foreach over iterable<Post>

namespace Types;

/** @param iterable<Post> $xs */
function f(iterable $xs): void {
    foreach ($xs as $x) { $x->/*|*/postOnly(); }
}
