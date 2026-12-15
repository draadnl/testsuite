<?php

use App\Http\Controllers\RunController;
use Illuminate\Support\Facades\Route;

// ponytail: demo zonder login; de echte versie zet hier Google-login (Socialite) voor.
Route::get('/', [RunController::class, 'create'])->name('home');
Route::get('/tests', [RunController::class, 'index'])->name('runs.index');
Route::post('/tests', [RunController::class, 'store'])->name('runs.store');
Route::get('/tests/{run}', [RunController::class, 'show'])->name('runs.show');
Route::get('/tests/{run}/werklijst.csv', [RunController::class, 'csv'])->name('runs.csv');
Route::post('/tests/{run}/opnieuw', [RunController::class, 'retry'])->name('runs.retry');
Route::post('/tests/{run}/uitzonderingen', [RunController::class, 'except'])->name('runs.except');
Route::delete('/tests/{run}/uitzonderingen/{ids}', [RunController::class, 'unexcept'])->where('ids', '[0-9,]+')->name('runs.unexcept');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';
