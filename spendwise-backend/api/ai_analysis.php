<?php
// Clear any existing headers to prevent duplicates
header_remove("Access-Control-Allow-Origin");

// Set single clean CORS and content headers
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json; charset=UTF-8");

// Handle preflight OPTIONS request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

$rawBody = file_get_contents("php://input");
$payload = json_decode($rawBody, true);
if (!is_array($payload)) {$payload = [];
}

$followUp = isset($payload['follow_up']) ? trim((string)$payload['follow_up']) : '';
$summaryData = isset($payload['summary']) && is_array($payload['summary']) ?$payload['summary'] : [];

// Simulate AI processing delay while keeping keys and fixtures server-side
sleep(rand(2, 3));

$jsonPath = __DIR__ . '/mock_ai_plan.json';$basePlan = [];
if (file_exists($jsonPath)) {
    $decoded = json_decode(file_get_contents($jsonPath), true);
    if (is_array($decoded)) {
        $basePlan =$decoded;
    }
}

$categoryTotals = isset($summaryData['category_totals']) && is_array($summaryData['category_totals'])
    ? $summaryData['category_totals']
    : [];

// Derive structured insights strictly from provided transaction summary without inventing numbers
$derivedInsights = [];
foreach ($categoryTotals as$entry) {
    if (!is_array($entry)) continue;
    $catName = isset($entry['category']) ? (string)$entry['category'] : 'Other Expense';$catTotal = isset($entry['total_kes']) ? floatval($entry['total_kes']) : 0;
    $txCount = isset($entry['count']) ? intval($entry['count']) : 0;
    if ($catTotal <= 0) continue;

    $suggestedCut = round($catTotal * 0.15, 0);$derivedInsights[] = [
        'title' => "Review {$catName} spending",
        'finding' => "Recorded KES " . number_format($catTotal, 2) . " across {$txCount} expense item(s) in {$catName}.",
        'estimated_kes_impact' => $suggestedCut,
        'suggested_action' => "Set a monthly cap for {$catName} and track recurring items in this category.",
        'category' => $catName,
    ];
}

if (empty($derivedInsights) && isset($basePlan['action_plan']) && is_array($basePlan['action_plan'])) {
    foreach ($basePlan['action_plan'] as $act) {$derivedInsights[] = [
            'title' => ($act['category'] ?? 'Category') . ' optimization',
            'finding' => $act['tip'] ?? 'Review recurring spending in this category.',
            'estimated_kes_impact' => 0,
            'suggested_action' => $act['tip'] ?? 'Track weekly spend against your target cap.',
            'category' => $act['category'] ?? 'Other Expense',
        ];
    }
}

$followUpAnswer = null;
if ($followUp !== '') {
    $topLine = !empty($derivedInsights)
        ? $derivedInsights[0]['finding'] . ' ' .$derivedInsights[0]['suggested_action']
        : 'No expense summary entries were provided yet.';
    $followUpAnswer = "Regarding \"{$followUp}\": Based only on your summarized transaction totals, {$topLine}";
}

$response = array_merge($basePlan, [
    'status' => 'success',
    'generated_at' => gmdate('c'),
    'insights' => $derivedInsights,
    'follow_up_answer' => $followUpAnswer,
]);

echo json_encode($response);
?>