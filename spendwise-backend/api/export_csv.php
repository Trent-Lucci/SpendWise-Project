<?php
// backend/api/export_csv.php

header_remove("Access-Control-Allow-Origin");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, OPTIONS");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once 'db_connect.php';

// Get user_id from query string
$userId = $_GET['user_id'] ?? null;

if (!$userId) {
    header("Content-Type: application/json; charset=UTF-8");
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "Unauthorized access. Missing user_id."]);
    exit();
}

try {
    // Fetch transactions specifically for this user
    $sql = "
        SELECT t.transaction_date, t.title, COALESCE(c.name, 'Uncategorized') AS category_name, t.type, t.amount
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        WHERE t.user_id = :user_id
        ORDER BY t.transaction_date DESC, t.id DESC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute([':user_id' => $userId]);
    $transactions = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Set headers to trigger file download in browser
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename=spendwise_transactions_' . date('Y-m-d') . '.csv');

    $output = fopen('php://output', 'w');

    // CSV Header row
    fputcsv($output, ['Date', 'Description', 'Category', 'Type', 'Amount (KES)']);

    // CSV Data rows
    foreach ($transactions as $t) {
        fputcsv($output, [
            $t['transaction_date'],
            $t['title'],
            $t['category_name'],
            $t['type'],
            $t['amount']
        ]);
    }

    fclose($output);
    exit();

} catch (Exception $e) {
    header("Content-Type: application/json; charset=UTF-8");
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => $e->getMessage()]);
}
?>