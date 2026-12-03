<?php

// object shape: object{owner: User}

namespace Types;

/** @return object{owner: User} */
function obj(): object { return anything(); }
obj()->owner->/*|*/userOnly();
