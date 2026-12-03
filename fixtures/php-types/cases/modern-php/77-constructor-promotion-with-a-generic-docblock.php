<?php

// constructor promotion with a generic docblock

namespace Types;

class Shelf {
    /** @param Collection<int, Post> $posts */
    public function __construct(public Collection $posts) {}
}
(new Shelf(new Collection([])))->posts->first()->/*|*/postOnly();
