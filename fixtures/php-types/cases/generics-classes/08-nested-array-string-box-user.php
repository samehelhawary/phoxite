<?php

// nested: array<string, Box<User>>

namespace Types;

/** @return array<string, Box<User>> */
function boxes(): array { return []; }
boxes()['k']->get()->/*|*/userOnly();
