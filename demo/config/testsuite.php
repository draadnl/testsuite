<?php

return [
    // Herd (php-fpm) kent de PATH van je shell niet, daarom het volledige pad.
    'node' => env('NODE_BINARY', 'node'),
    // Wie de analysepagina ziet (komma-gescheiden e-mailadressen).
    'beheerders' => array_filter(array_map('trim', explode(',', strtolower((string) env('TESTSUITE_BEHEERDERS', 'freek@draad.nu'))))),
];
