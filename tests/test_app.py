import io, subprocess, tempfile, unittest
from pathlib import Path
from fastapi.testclient import TestClient
from PIL import Image
from app import app
class MediaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client=TestClient(app)
        cls.temp=tempfile.TemporaryDirectory()
        cls.video=Path(cls.temp.name)/'sample.mp4'
        subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=size=640x480:rate=10','-f','lavfi','-i','sine=frequency=440:sample_rate=44100','-t','0.8','-c:v','libx264','-c:a','aac',str(cls.video)],check=True)
        photo=io.BytesIO();Image.new('RGB',(64,48),'teal').save(photo,format='PNG');cls.photo=photo.getvalue()
    @classmethod
    def tearDownClass(cls): cls.temp.cleanup()
    def upload(self,route,name,data,fmt=None,quality='original'):
        return self.client.post(route,files={'file':(name,data)},data={'format':fmt,'quality':quality,'bitrate':192} if fmt else {})
    def test_health(self): self.assertTrue(self.client.get('/health').json()['ok'])
    def test_video_inspect(self):
        r=self.upload('/inspect','test.mp4',self.video.read_bytes())
        self.assertEqual(r.status_code,200,r.text); i=r.json(); self.assertEqual(i['width'],640); self.assertIn('mp3',i['formats']);self.assertEqual(i['qualities'],['original','360','240','144'])
    def test_mp4_quality(self):
        r=self.upload('/convert','test.mp4',self.video.read_bytes(),'mp4','360');self.assertEqual(r.status_code,200,r.text[:100] if not r.is_success else '')
        p=Path(self.temp.name)/'out.mp4';p.write_bytes(r.content)
        i=self.upload('/inspect',p.name,p.read_bytes()).json();self.assertEqual((i['width'],i['height']),(480,360));self.assertTrue(i['audio'])
    def test_mp3(self):
        r=self.upload('/convert','test.mp4',self.video.read_bytes(),'mp3');self.assertEqual(r.status_code,200);i=self.upload('/inspect','out.mp3',r.content).json();self.assertEqual(i['kind'],'audio')
    def test_photo(self):
        r=self.upload('/convert','img.png',self.photo,'webp');self.assertEqual(r.status_code,200,r.text[:100] if r.status_code!=200 else ''); self.assertEqual(Image.open(io.BytesIO(r.content)).size,(64,48))
    def test_invalid(self):
        self.assertEqual(self.upload('/inspect','list.m3u8',b'http://example.com/file').status_code,415)
        self.assertEqual(self.upload('/convert','test.mp4',self.video.read_bytes(),'mp4','2160').status_code,400)
        self.assertEqual(self.upload('/convert','test.mp4',self.video.read_bytes(),'../../wrong').status_code,400)
    def test_home(self):self.assertIn('MediaUnwrap',self.client.get('/').text)
if __name__=='__main__': unittest.main()
