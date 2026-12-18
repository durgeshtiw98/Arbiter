import time
import unittest
from unittest.mock import patch
from backend.agent import Dispute
from backend.jobs import create_job, get_job

class JobTests(unittest.TestCase):
    def setUp(self):
        self.dispute = Dispute(dispute_id='D-TEST', transaction_id='T-0001', customer_id='C-0001', claim='My order never arrived.')
    def wait_for_job(self, job_id):
        for _ in range(100):
            job = get_job(job_id)
            if job['status'] in ('complete', 'failed'): return job
            time.sleep(.01)
        self.fail('Job did not finish')
    def test_success_requires_a_saved_draft(self):
        def fake_run(dispute, progress):
            for stage in ('investigator', 'policy', 'coordinator', 'writer'):
                progress(stage, 'running'); progress(stage, 'complete')
            return {'draft': {'text': 'Ready for review'}, 'decision': 'refund'}
        with patch('backend.jobs.run', fake_run):
            job = self.wait_for_job(create_job(self.dispute))
        self.assertEqual(job['status'], 'complete')
        self.assertTrue(all(status == 'complete' for status in job['stages'].values()))
    def test_failed_agent_marks_active_stage(self):
        def fake_run(dispute, progress):
            progress('investigator', 'running')
            return {'draft': None, 'reason': 'Required evidence is missing.'}
        with patch('backend.jobs.run', fake_run):
            job = self.wait_for_job(create_job(self.dispute))
        self.assertEqual(job['status'], 'failed')
        self.assertEqual(job['stages']['investigator'], 'failed')
        self.assertEqual(job['error'], 'Required evidence is missing.')

if __name__ == '__main__': unittest.main()
