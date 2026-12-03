<?php
// api/upload_csv.php - JWT-Secured CSV Ingestion Engine

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

require_once 'jwt_helper.php';
ini_set('display_errors', 0);

$host = '127.0.0.1';
$db   = 'spendwise_db';
$user = 'root';
$pass = '';

try {
    $pdo = new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (PDOException $e) {
    echo json_encode(["status" => "error", "message" => "DB Connection Error: " . $e->getMessage()]);
    exit;
}

$userId = getAuthenticatedUserId();

if (!$userId) {
    http_response_code(401);
    echo json_encode(["status" => "error", "message" => "Unauthorized access."]);
    exit;
}

$rawInput = file_get_contents('php://input');
$jsonParsed = json_decode($rawInput, true);

$rawCsvData = is_array($jsonParsed) && isset($jsonParsed['csv_data']) ? $jsonParsed['csv_data'] : $rawInput;

if (empty(trim($rawCsvData))) {
    echo json_encode(["status" => "error", "message" => "No CSV data received."]);
    exit;
}

$tempStream = fopen('php://temp', 'r+');
fwrite($tempStream, $rawCsvData);
rewind($tempStream);

$categoryMap = [];
try {
    $stmt = $pdo->prepare("SELECT id, name FROM categories WHERE user_id = :user_id OR user_id IS NULL");
    $stmt->execute([':user_id' => $userId]);
    while ($row = $stmt->fetch()) {
        $categoryMap[strtolower(trim($row['name']))] = (int)$row['id'];
    }
} catch (Exception $e) {}

$firstLine = strtok($rawCsvData, "\r\n");
$delimiter = ',';
if (substr_count($firstLine, ';') > substr_count($firstLine, ',')) {
    $delimiter = ';';
} elseif (substr_count($firstLine, "\t") > substr_count($firstLine, ',')) {
    $delimiter = "\t";
}

$headers = fgetcsv($tempStream, 0, $delimiter);
if (!$headers) {
    fclose($tempStream);
    echo json_encode(["status" => "error", "message" => "CSV header is empty."]);
    exit;
}

$headerMap = [];
foreach ($headers as $index => $header) {
    $cleanHeader = strtolower(trim(preg_replace('/[\xFF\xFE\xEF\xBB\xBF\x22\x27]/', '', $header)));
    $headerMap[$cleanHeader] = $index;
}

$dateIdx     = $headerMap['date'] ?? $headerMap['date_time'] ?? $headerMap['txn_date'] ?? 0;
$drcrIdx     = $headerMap['drcr'] ?? $headerMap['type'] ?? $headerMap['txn_type'] ?? null;
$amountIdx   = $headerMap['amount'] ?? $headerMap['sum'] ?? 2;
$nameIdx     = $headerMap['name'] ?? $headerMap['payee'] ?? $headerMap['description'] ?? null;
$modeIdx     = $headerMap['mode'] ?? null;
$categoryIdx = $headerMap['category'] ?? $headerMap['cat'] ?? null;

function parseUniversalDate($rawDate) {
    $rawDate = trim($rawDate);
    if (empty($rawDate)) return date('Y-m-d');
    $cleanDate = str_replace(['.', '/'], '-', $rawDate);
    $parts = explode('-', $cleanDate);

    if (count($parts) === 3) {
        $p1 = intval($parts[0]);
        $p2 = intval($parts[1]);
        $p3 = intval($parts[2]);

        if ($p3 > 1000) {
            return sprintf('%04d-%02d-%02d', $p3, $p2, $p1);
        } elseif ($p1 > 1000) {
            return sprintf('%04d-%02d-%02d', $p1, $p2, $p3);
        }
    }
    $ts = strtotime($rawDate);
    return $ts ? date('Y-m-d', $ts) : date('Y-m-d');
}

$insertedCount = 0;

while (($row = fgetcsv($tempStream, 0, $delimiter)) !== false) {
    if (count($row) < 2) continue;

    $rawAmount = $row[$amountIdx] ?? '0';
    $amount = floatval(preg_replace('/[^\d.]/', '', $rawAmount));
    if ($amount <= 0) continue;

    $title = '';
    if ($nameIdx !== null && isset($row[$nameIdx]) && trim($row[$nameIdx]) !== '') {
        $title = trim($row[$nameIdx]);
    } elseif ($modeIdx !== null && isset($row[$modeIdx]) && trim($row[$modeIdx]) !== '') {
        $title = 'Payment via ' . trim($row[$modeIdx]);
    } else {
        $title = 'Bank Transaction';
    }

    $type = 'expense';
    if ($drcrIdx !== null && isset($row[$drcrIdx])) {
        $typeVal = strtolower(trim($row[$drcrIdx]));
        if (in_array($typeVal, ['cr', 'credit', 'income', 'c'])) {
            $type = 'income';
        }
    }

    $rawDate = $row[$dateIdx] ?? '';
    $transactionDate = parseUniversalDate($rawDate);

    $catRaw = ($categoryIdx !== null && isset($row[$categoryIdx])) ? strtolower(trim($row[$categoryIdx])) : '';
    $categoryId = $categoryMap[$catRaw] ?? null;

    try {
        $stmt = $pdo->prepare("
            INSERT INTO transactions (title, amount, type, category_id, transaction_date, user_id)
            VALUES (:title, :amount, :type, :category_id, :transaction_date, :user_id)
        ");
        $stmt->execute([
            ':title'            => $title,
            ':amount'           => $amount,
            ':type'             => $type,
            ':category_id'      => $categoryId,
            ':transaction_date' => $transactionDate,
            ':user_id'          => $userId
        ]);
        $insertedCount++;
    } catch (Exception $e) {}
}

fclose($tempStream);

echo json_encode([
    "status" => "success",
    "message" => "CSV parsed successfully",
    "inserted_count" => $insertedCount
]);
exit;
?>