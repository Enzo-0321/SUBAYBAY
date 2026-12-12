<?php
/** Non-destructive route checks using in-memory fixtures; never connects to MySQL. */
class TestResponse extends Exception { public $status; public $data; function __construct($s,$d){$this->status=$s;$this->data=$d;} }
function json_out($data,$status=200){throw new TestResponse($status,$data);}
function fail($status,$message,$extra=[]){json_out(['message'=>$message]+$extra,$status);}
function require_login($roles=[]){global $actor; if(!in_array($actor['role'],$roles,true))fail(403,'Forbidden');return $actor;}
function read_body(){return $GLOBALS['body'];}
function field_str($b,$k,$max=255,$label=null){$v=trim((string)($b[$k]??'')); if(strlen($v)>$max)fail(400,'Too long');return $v;}
function field_required($b,$k,$max,$label){$v=field_str($b,$k,$max,$label);if($v==='')fail(400,'Required');return $v;}
function password_problem($p){return strlen($p)<8||!preg_match('/[a-z]/i',$p)||!preg_match('/\d/',$p)?'Weak password':null;}
function route_id($p){return (int)$p;}
class FakeDb {public $tx=false;function beginTransaction(){$this->tx=true;}function rollBack(){$this->tx=false;}function commit(){$this->tx=false;}function inTransaction(){return $this->tx;}function lastInsertId(){return 12;}}
function db(){static $db;return $db??($db=new FakeDb());}
$users=[['id'=>1,'barangay_id'=>1,'role'=>'secretary','username'=>'secretary_test']];$requests=[];$captured=[];
function q_one($sql,$args=[]){global $users,$requests;
 if(strpos($sql,'SHOW TABLES')!==false)return ['table'=>'account_creation_requests'];
 if(strpos($sql,'FROM barangays')!==false)return $args[0]===1?['id'=>1]:null;
 if(strpos($sql,'FROM users WHERE barangay_id')!==false){foreach($users as $u)if($u['barangay_id']===$args[0]&&$u['role']===$args[1])return $u;return null;}
 if(strpos($sql,'FROM users WHERE username')!==false){foreach($users as $u)if($u['username']===$args[0])return $u;return null;}
 if(strpos($sql,'FROM account_creation_requests')!==false){foreach($requests as $r)if($r['barangay_id']===$args[0]&&$r['role']===$args[1]&&$r['status']==='pending')return $r;return null;}
 if(strpos($sql,'FROM users WHERE id')!==false){foreach($users as $u)if($u['id']===$args[0])return $u;return null;}
 throw new Exception('Unhandled query '.$sql);
}
function q($sql,$args=[]){global $users,$requests;
 if(strpos($sql,'INSERT INTO users')!==false){$users[]=['id'=>12,'username'=>$args[0],'hash'=>$args[1],'name'=>$args[2],'role'=>$args[3],'barangay_id'=>$args[4]];return;}
 if(strpos($sql,'INSERT INTO account_creation_requests')!==false){$requests[]=['barangay_id'=>$args[0],'role'=>$args[1],'full_name'=>$args[2],'status'=>'pending'];return;}
 if(strpos($sql,'UPDATE account_creation_requests')!==false){foreach($requests as &$r)if($r['barangay_id']===$args[0]&&$r['role']===$args[1])$r['status']='fulfilled';return;}
 if(strpos($sql,'DELETE FROM login_attempts')!==false)return;
 if(strpos($sql,'DELETE FROM users')!==false){$users=array_values(array_filter($users,fn($u)=>$u['id']!==$args[0]));return;}
 throw new Exception('Unhandled write '.$sql);
}
function now_sql(){return '2026-12-12 12:00:00';}
function assignment_rows($filters=[]){$GLOBALS['captured']=$filters;return [];}
function rank_barangays($filters=[]){$GLOBALS['captured']=$filters;return [];}
require __DIR__.'/../api/routes/accounts.php';
require __DIR__.'/../api/routes/reports.php';
function run($fn,$method,$path,$payload=[]){$GLOBALS['body']=$payload;try{$fn($method,$path);}catch(TestResponse $r){return $r;}throw new Exception('No response');}
function check($name,$ok){if(!$ok)throw new Exception('FAIL '.$name);echo 'PASS '.$name.PHP_EOL;}
$actor=['id'=>1,'role'=>'secretary','barangay_id'=>1];
check('Secretary cannot create credentials',run('route_accounts','POST',[],[])->status===403);
check('Secretary account creation requests disabled',run('route_account_requests','POST',[],['role'=>'secretary','name'=>'Duplicate'])->status===403);
check('Secretary cannot request even vacant Captain position',run('route_account_requests','POST',[],['role'=>'captain','name'=>'Captain Test','barangayId'=>99])->status===403);
$requests[]=['barangay_id'=>1,'role'=>'captain','full_name'=>'Historical request','status'=>'pending'];
$actor=['id'=>99,'role'=>'super-admin','barangay_id'=>null];
$new=['barangayId'=>1,'role'=>'captain','name'=>'Captain Test','username'=>'captain_test','newPassword'=>'TestPass123'];
check('Admin account created, request fulfilled, password hashed',run('route_accounts','POST',[],$new)->status===201 && $requests[0]['status']==='fulfilled' && password_verify('TestPass123',$users[1]['hash']));
check('Duplicate captain rejected',run('route_accounts','POST',[],array_replace($new,['username'=>'other']))->status===409);
check('Permanent deletion only removes selected user',run('route_accounts','DELETE',['12'])->status===200 && count($users)===1 && $users[0]['id']===1);
foreach(['MONTHLY','WEEKLY','NORMAL','YEARLY'] as $freq){$_GET=['type'=>'summary','frequency'=>$freq,'dateFrom'=>'2026-12-01','dateTo'=>'2026-12-31'];check('Report date filters '.$freq,run('route_reports','GET',[])->status===200&&$captured['dateFrom']==='2026-12-01'&&$captured['dateTo']==='2026-12-31'&&$captured['frequency']===$freq);}
$_GET=['type'=>'ranking','dateFrom'=>'2026-12-31','dateTo'=>'2026-12-01'];check('Reversed report date range rejected',run('route_reports','GET',[])->status===400);
$_GET=['type'=>'summary','dateFrom'=>'2026-02-31','dateTo'=>'2026-12-01'];check('Invalid calendar date rejected',run('route_reports','GET',[])->status===400);
