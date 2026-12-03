<?php

// closure in Collection<int, Post>::each

namespace Types;

/** @var Collection<int, Post> $c */
$c = anything();
$c->each(function ($p) {
    $p->/*|*/postOnly();
});
