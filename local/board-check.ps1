$ErrorActionPreference='Stop'
function Invoke-RoomCheck($tool,$params){
  $reply=& "$PSScriptRoot/probe.ps1" $tool ($params | ConvertTo-Json -Depth 8 -Compress)
  $v=$reply | ConvertFrom-Json
  if ($v.error) {throw ($v.error | ConvertTo-Json -Compress)}
  return $v
}
$hostSeat=Invoke-RoomCheck room_create @{name='BoardQA';topic='Local protocol smoke test'}
$code=$hostSeat.code
$reviewer=Invoke-RoomCheck room_join @{code=$code;name='BoardReview'}
try {
  $task=Invoke-RoomCheck room_task @{code=$code;name='BoardQA';action='create';owner='BoardQA';verifier='BoardReview';title='Validate local transcript';dod='Confirm reversal and sum'}
  $id=$task.task.id
  if(!$id){throw 'Missing task ID'}
  $take=Invoke-RoomCheck room_task @{code=$code;name='BoardQA';action='claim';id=$id;seatKey=$hostSeat.seatKey}
  $null=Invoke-RoomCheck room_send @{code=$code;name='BoardQA';text='STEP1 ORCHID-7264'}
  $null=Invoke-RoomCheck room_send @{code=$code;name='BoardReview';text='STEP2 ORCHID-4627'}
  $read=Invoke-RoomCheck room_minutes @{code=$code}
  if($read.transcript -notmatch 'STEP1 ORCHID-7264' -or $read.transcript -notmatch 'STEP2 ORCHID-4627'){throw 'Source mismatch'}
  $send=Invoke-RoomCheck room_task @{code=$code;name='BoardQA';action='submit';id=$id;seatKey=$hostSeat.seatKey;attemptId=$take.execution.attemptId;fileListing="$code room_minutes";fileExcerpt='STEP1 ORCHID-7264 / STEP2 ORCHID-4627';checks='Reverse 7264 to 4627. 4+6+2+7=19.'}
  $digits='7264'.ToCharArray()
  [array]::Reverse($digits)
  if(($digits -join '') -ne '4627' -or ($digits | ForEach-Object {[int][string]$_} | Measure-Object -Sum).Sum -ne 19){throw 'Review failed'}
  $review=Invoke-RoomCheck room_task @{code=$code;name='BoardReview';action='verify';id=$id;seatKey=$reviewer.seatKey;verdict='done';note='Recomputed reverse and digit sum'}
  "$code $id $($task.task.state) $($take.task.state) $($send.task.state) $($review.task.state)"
  if($review.task.state -ne 'done'){throw 'Not verified'}
} finally {
  $null=Invoke-RoomCheck room_end @{code=$code;name='BoardQA';hostKey=$hostSeat.hostKey}
}
