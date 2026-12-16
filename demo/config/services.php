<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    // Inloggen via Studio (zie StudioLoginController). Client = de Draadcore-login van Studio.
    'studio' => [
        'url' => rtrim(env('STUDIO_URL', 'https://studio.draad.nl'), '/'),
        'client_id' => env('STUDIO_CLIENT_ID', '0b6a3c1e-7d2f-4f5a-9c8e-497d0a7c0b1e'),
        // Zelfde waarde als SCREENSHOT_SECRET van Studio: opent ontwerp-previews achter het klantwachtwoord.
        'preview_token' => env('STUDIO_PREVIEW_TOKEN'),
    ],

];
