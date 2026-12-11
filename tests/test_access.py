"""Access-control regression tests, independent of the user's database and lock file."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from daybook.http.router import ApiError
from daybook.security import access


class AccessTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for key,val in [('FILE',Path(tmp.name)/'lock'),('SESSIONS',{}),('CHALLENGES',{}),('ATTEMPTS',[])]:
            p=patch.object(access,key,val);p.start();self.addCleanup(p.stop)
        self.pw='test-only local password'
        self.headers={'X-Daybook-Session':access.handle('configure',{'password':self.pw},{})['session']}

    def test_hash_and_reset(self):
        self.assertNotIn(self.pw,access.FILE.read_text())
        self.assertFalse(access.authorized({}))
        self.assertTrue(access.authorized(self.headers))
        with self.assertRaises(ApiError):
            access.handle('configure',{'disable':True,'current':self.pw},{})
        access.handle('configure',{'password':'new test password','current':self.pw},self.headers)
        self.assertFalse(access.authorized(self.headers))
        with self.assertRaises(ApiError):
            access.handle('login',{'password':self.pw},{})

    def test_expiry_and_lockout(self):
        with patch.object(access.time,'monotonic',return_value=access.time.monotonic()+access.IDLE+1):
            self.assertFalse(access.authorized(self.headers))
        for _ in range(6):
            with self.assertRaises(ApiError):access.handle('login',{'password':'wrong'},{})
        with self.assertRaises(ApiError) as ctx:access.handle('login',{'password':self.pw},{})
        self.assertEqual(ctx.exception.status,429)

    def test_corrupt_file_fails_closed(self):
        access.FILE.write_text('{')
        self.assertFalse(access.authorized({}))
        with self.assertRaises(ValueError):access.handle('status',{},{})

if __name__=='__main__':unittest.main()

