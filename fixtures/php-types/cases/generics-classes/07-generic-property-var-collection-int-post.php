<?php

// generic property: @var Collection<int, Post>

namespace Types;

class Blog {
    /** @var Collection<int, Post> */
    public Collection $posts;
}
function f(Blog $b): void {
    $b->posts->first()->/*|*/postOnly();
}
