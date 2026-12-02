BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
ALTER TABLE public.appointment_command_preparations
  DROP CONSTRAINT appointment_command_preparations_action_check;
ALTER TABLE public.appointment_command_preparations
  ADD CONSTRAINT appointment_command_preparations_action_check
  CHECK (action IN (
    'approve', 'follow-up', 'reject', 'no-show',
    'reschedule', 'decline-reschedule', 'accept-reschedule',
    'cancel', 'complete', 'schedule.write', 'blocks.write'
  ));
COMMIT;
