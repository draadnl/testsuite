<?php

use App\Http\Controllers\RunController;
use App\Http\Controllers\StudioLoginController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    // Eerst een eigen pagina met een knop; pas na de klik naar Studio.
    Route::get('/login', fn () => Inertia\Inertia::render('testsuite/login', ['error' => session('error')]))->name('login');
    Route::get('/login/studio', [StudioLoginController::class, 'redirect'])->name('login.studio');
    Route::get('/auth/studio/callback', [StudioLoginController::class, 'callback'])->name('login.callback');
});

Route::middleware('auth')->group(function () {
    Route::get('/', [RunController::class, 'create'])->name('home');
    Route::get('/tests', [RunController::class, 'index'])->name('runs.index');
    Route::get('/analyse', App\Http\Controllers\AnalyseController::class)->middleware('can:analyse')->name('analyse');
    Route::get('/checks', fn () => Inertia\Inertia::render('testsuite/checks', [
        'themes' => collect(App\Support\Score::THEMES)->map(fn ($name, $key) => ['key' => $key, 'name' => $name, 'available' => ! in_array($key, App\Support\Score::NOT_BUILT), 'checks' => App\Support\Checks::LIST[$key] ?? []])->values(),
        'sources' => App\Support\Checks::SOURCES,
        'weights' => App\Support\Score::WEIGHT,
    ]))->name('checks');
    Route::post('/tests', [RunController::class, 'store'])->name('runs.store');
    Route::get('/tests/{run}', [RunController::class, 'show'])->name('runs.show');
    Route::delete('/tests/{run}', [RunController::class, 'destroy'])->name('runs.destroy');
    Route::get('/tests/{run}/rapport.pdf', [RunController::class, 'pdf'])->name('runs.pdf');
    Route::get('/tests/{run}/werklijst.csv', [RunController::class, 'csv'])->name('runs.csv');
    Route::get('/tests/{run}/shots/{file}', [RunController::class, 'shot'])->where('file', '(voor/)?[A-Za-z0-9-]+\.jpg')->name('runs.shot');
    Route::post('/tests/{run}/afvinken', [RunController::class, 'vink'])->name('runs.vink');
    Route::post('/tests/{run}/stop', [RunController::class, 'stop'])->name('runs.stop');
    Route::post('/tests/{run}/opnieuw', [RunController::class, 'retry'])->name('runs.retry');
    Route::post('/tests/{run}/uitzonderingen', [RunController::class, 'except'])->name('runs.except');
    Route::delete('/tests/{run}/uitzonderingen/{ids}', [RunController::class, 'unexcept'])->where('ids', '[0-9,]+')->name('runs.unexcept');
});
