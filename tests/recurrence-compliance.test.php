<?php
// Isolated recurrence/compliance fixtures: never connect to the live database.
class TestResponse extends Exception { public $status; public $data; function __construct($s,$d){$this->status=$s;$this->data=$d;} }
function fail($status,$message){throw new TestResponse($status,['message'=>$message]);}
function json_out($data,$status=200){throw new TestResponse($status,$data);}
function cfg($key,$default=null){return $default;}
function require_login($roles){global $actor;if(!in_array($actor['role'],$roles,true))fail(403,'Forbidden');return $actor;}
function field_str($b,$k,$max=255,$label=null){return trim((string)($b[$k]??''));}
function field_required($b,$k,$max,$label){$v=field_str($b,$k,$max);if(!$v)fail(400,'Required');return $v;}
function parse_datetime($s){return $s?str_replace('T',' ',$s).(strlen($s)===16?':00':''):null;}
function placeholders($n){return implode(',',array_fill(0,$n,'?'));}
function q_val($sql,$args=[]){return count($args);}
function now_sql(){return '2026-12-12 12:00:00';}
function assignment_rows($filters=[]){$GLOBALS['captured']=$filters;return [];}
require __DIR__.'/../api/lib/recurrence.php';
require __DIR__.'/../api/routes/activities.php';
require __DIR__.'/../api/routes/compliance.php';
function check($name,$ok){if(!$ok)throw new Exception('FAIL '.$name);echo 'PASS '.$name.PHP_EOL;}
function status_of($fn){try{$fn();return 200;}catch(TestResponse $r){return $r->status;}}
$base=['title'=>'Test','description'=>'Test','frequency'=>'WEEKLY','period'=>'Week','deadline'=>'2026-12-12T17:00','cutoff'=>'2026-12-13T17:00','barangayIds'=>[1],'recurrenceEndDate'=>'2026-12-19'];
foreach(['WEEKLY','MONTHLY','YEARLY'] as $freq){$d=validate_activity(array_replace($base,['frequency'=>$freq]));check($freq.' ending date saved',$d['recurrenceEndDate']==='2026-12-19');}
check('Normal event ignores end',validate_activity(array_replace($base,['frequency'=>'NORMAL']))['recurrenceEndDate']===null);
check('Missing end rejected',status_of(fn()=>validate_activity(array_replace($base,['recurrenceEndDate'=>''])))===400);
check('Earlier end rejected',status_of(fn()=>validate_activity(array_replace($base,['recurrenceEndDate'=>'2026-12-11'])))===400);
check('Impossible date rejected',status_of(fn()=>validate_activity(array_replace($base,['recurrenceEndDate'=>'2026-12-32'])))===400);
$week=compute_next_occurrence('2026-12-12 17:00:00','2026-12-13 17:00:00','WEEKLY');check('Weekly ending date inclusive',recurrence_allows_occurrence($week['deadline'],'2026-12-19'));
check('Weekly excludes after ending date',!recurrence_allows_occurrence($week['deadline'],'2026-12-18'));
$month=compute_next_occurrence('2028-01-31 12:00:00','2028-02-01 12:00:00','MONTHLY',31);check('Monthly leap-month deadline',str_starts_with($month['deadline'],'2028-02-29')&&!recurrence_allows_occurrence($month['deadline'],'2028-02-28'));
$year=compute_next_occurrence('2028-02-29 12:00:00','2028-03-01 12:00:00','YEARLY',29);check('Yearly leap-day deadline',str_starts_with($year['deadline'],'2029-02-28')&&recurrence_allows_occurrence($year['deadline'],'2029-02-28'));
foreach(['captain','secretary'] as $r){$actor=['role'=>$r,'barangay_id'=>7];$_GET=['frequency'=>'WEEKLY','dateFrom'=>'2026-12-01','dateTo'=>'2026-12-07','barangayId'=>99];check($r.' date filter scoped to own barangay',status_of(fn()=>route_compliance('GET',[]))===200&&$captured['barangayId']===7&&$captured['dateFrom']==='2026-12-01'&&$captured['dateTo']==='2026-12-07');$_GET=['dateFrom'=>'2026-12-07','dateTo'=>'2026-12-01'];check($r.' rejects reversed date range',status_of(fn()=>route_compliance('GET',[]))===400);}
