<?php
ob_start();

// 1. REMOVED REDUNDANT CORS HEADERS (Handled globally by .htaccess to prevent duplicate header crashes)
// Only setting content type and buffering controls here
header("Content-Type: application/json; charset=UTF-8");

ini_set('display_errors', 0);
ini_set('log_errors', 1);

try {
    require_once 'db_connect.php';
} catch (Throwable $e) {
    ob_end_clean();
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "Database connection failed: " . $e->getMessage()]);
    exit();
}

function determineTransactionType($title, $category, $explicitType = null) {
    if ($explicitType && in_array(strtolower($explicitType), ['income', 'expense'])) {
        return strtolower($explicitType);
    }

    $titleLower = strtolower($title);
    $categoryLower = strtolower($category);

    $incomeKeywords = [
        'freelance', 'salary', 'payroll', 'paycheck', 'stipend', 
        'dividend', 'refund', 'reimbursement', 'deposit', 'bonus', 'transfer in', 'income'
    ];

    foreach ($incomeKeywords as $keyword) {
        if (strpos($titleLower, $keyword) !== false || strpos($categoryLower, $keyword) !== false) {
            return 'income';
        }
    }

    return 'expense';
}

function getOrGenerateCategoryId($pdo, $categoryName) {
    $categoryName = !empty($categoryName) ? trim($categoryName) : 'Uncategorized';

    $stmt = $pdo->prepare("SELECT id FROM categories WHERE name = :name LIMIT 1");
    $stmt->execute([':name' => $categoryName]);
    $cat = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($cat) {
        return $cat['id'];
    }

    try {
        $insertStmt = $pdo->prepare("INSERT INTO categories (name) VALUES (:name)");
        $insertStmt->execute([':name' => $categoryName]);
        return $pdo->lastInsertId();
    } catch (PDOException $e) {
        return null;
    }
}

function formatSqlDate($rawDate) {
    if (empty($rawDate)) {
        return date('Y-m-d H:i:s');
    }
    $timestamp = strtotime($rawDate);
    if ($timestamp === false) {
        return date('Y-m-d H:i:s');
    }
    return date('Y-m-d H:i:s', $timestamp);
}

// Extract user_id from query params or request payload for account isolation
$userId = $_GET['user_id'] ?? null;
if (!$userId && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $rawInputCheck = file_get_contents("php://input");
    $inputCheck = json_decode($rawInputCheck, true);
    $userId = $inputCheck['user_id'] ?? null;
}

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        if (!$userId) {
            ob_end_clean();
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Unauthorized: Missing user_id parameter"]);
            exit();
        }

        try {
            $sql = "
                SELECT t.id, t.title, t.amount, t.type, t.transaction_date, t.created_at, t.user_id,
                       COALESCE(c.name, 'Uncategorized') AS category_name
                FROM transactions t
                LEFT JOIN categories c ON t.category_id = c.id
                WHERE t.user_id = :user_id
                ORDER BY t.transaction_date DESC, t.id DESC
            ";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([':user_id' => $userId]);
            $transactions = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $totalIncome = 0;
            $totalExpense = 0;

            foreach ($transactions as $t) {
                $amount = floatval($t['amount']);
                $type = strtolower($t['type']);

                if ($type === 'income') {
                    $totalIncome += $amount;
                } else {
                    $totalExpense += $amount;
                }
            }

            $netBalance = $totalIncome - $totalExpense;

            ob_end_clean();
            echo json_encode([
                "status" => "success",
                "data" => [
                    "summary" => [
                        "total_income" => $totalIncome,
                        "total_expense" => $totalExpense,
                        "net_balance" => $netBalance
                    ],
                    "transactions" => $transactions
                ]
            ]);
        } catch (PDOException $e) {
            ob_end_clean();
            http_response_code(500);
            echo json_encode(["status" => "error", "message" => "Query error: " . $e->getMessage()]);
        }
        break;

    case 'POST':
        $rawInput = file_get_contents("php://input");
        $input = json_decode($rawInput, true);

        if (!$input) {
            ob_end_clean();
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Invalid JSON payload"]);
            exit();
        }

        $userId = $input['user_id'] ?? $userId;
        if (!$userId) {
            ob_end_clean();
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Unauthorized: Missing user_id payload"]);
            exit();
        }

        try {
            $items = isset($input['batch']) && is_array($input['batch']) ? $input['batch'] : [$input];

            $stmt = $pdo->prepare("
                INSERT INTO transactions (title, amount, type, category_id, transaction_date, user_id) 
                VALUES (:title, :amount, :type, :category_id, :transaction_date, :user_id)
            ");

            $insertedCount = 0;

            foreach ($items as $item) {
                $title = trim($item['title'] ?? $item['Transaction Description'] ?? $item['Description'] ?? 'Untitled Transaction');
                $rawAmount = $item['amount'] ?? $item['Amount'] ?? 0;
                $amount = abs(floatval(str_replace(',', '', $rawAmount)));
                $categoryStr = trim($item['category_name'] ?? $item['Category'] ?? $item['category'] ?? 'Uncategorized');
                $rawType = $item['type'] ?? $item['Type'] ?? null;
                $rawDate = $item['transaction_date'] ?? $item['Date'] ?? $item['date'] ?? null;
                
                $transactionDate = formatSqlDate($rawDate);

                if (empty($title)) {
                    $title = 'Untitled Transaction';
                }

                $type = determineTransactionType($title, $categoryStr, $rawType);
                $categoryId = getOrGenerateCategoryId($pdo, $categoryStr);

                $stmt->execute([
                    ':title'            => $title,
                    ':amount'           => $amount,
                    ':type'             => $type,
                    ':category_id'      => $categoryId,
                    ':transaction_date' => $transactionDate,
                    ':user_id'          => $userId
                ]);

                $insertedCount++;
            }

            if ($insertedCount === 0) {
                ob_end_clean();
                http_response_code(400);
                echo json_encode(["status" => "error", "message" => "No valid transaction records processed"]);
                exit();
            }

            ob_end_clean();
            echo json_encode([
                "status" => "success",
                "message" => "{$insertedCount} transaction(s) logged successfully"
            ]);
        } catch (PDOException $e) {
            ob_end_clean();
            http_response_code(500);
            echo json_encode(["status" => "error", "message" => "Database error: " . $e->getMessage()]);
        }
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        $clearAll = $_GET['clear_all'] ?? false;
        $userId = $_GET['user_id'] ?? null;

        if (!$userId) {
            ob_end_clean();
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Unauthorized: Missing user_id"]);
            exit();
        }

        try {
            if ($clearAll) {
                $stmt = $pdo->prepare("DELETE FROM transactions WHERE user_id = :user_id");
                $stmt->execute([':user_id' => $userId]);
                ob_end_clean();
                echo json_encode(["status" => "success", "message" => "All transactions cleared for this account"]);
            } else if ($id) {
                $stmt = $pdo->prepare("DELETE FROM transactions WHERE id = :id AND user_id = :user_id");
                $stmt->execute([':id' => $id, ':user_id' => $userId]);
                ob_end_clean();
                echo json_encode(["status" => "success", "message" => "Transaction deleted"]);
            } else {
                ob_end_clean();
                http_response_code(400);
                echo json_encode(["status" => "error", "message" => "Missing transaction ID"]);
            }
        } catch (PDOException $e) {
            ob_end_clean();
            http_response_code(500);
            echo json_encode(["status" => "error", "message" => "Database error: " . $e->getMessage()]);
        }
        break;

    default:
        ob_end_clean();
        http_response_code(405);
        echo json_encode(["status" => "error", "message" => "Method not allowed"]);
        break;
}
?>