<?php

// usort callback over list<Post>

namespace Types;

/** @var list<Post> $l */
$l = anything();
usort($l, function ($a, $b) {
    $a->/*|*/postOnly();
    return 0;
});
