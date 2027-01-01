package com.qinghe.campus;

import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.*;
import java.util.concurrent.Semaphore;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import static com.qinghe.campus.Values.*;

/** Only decoded pixels enter storage. Do not copy camera metadata into a proof or avatar. */
final class ImageSanitizer {
    private ImageSanitizer(){}
    static final int MAX_BYTES=3*1024*1024;
    private static final Semaphore workers=new Semaphore(2);

    static byte[] encode(byte[] bytes,boolean png){
        if(!workers.tryAcquire())throw new Failure(429,"图片处理中，请稍后重试");
        try(var stream=new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))){
            var readers=ImageIO.getImageReaders(stream);
            check(readers.hasNext(),"图片格式无效");
            var reader=readers.next();
            BufferedImage decoded;
            try{
                reader.setInput(stream,true,true);
                int w=reader.getWidth(0),h=reader.getHeight(0);
                check(w>0&&h>0&&(long)w*h<=32000000,"图片分辨率过大");
                var params=reader.getDefaultReadParam();
                int sample=(Math.max(w,h)+3199)/3200;
                params.setSourceSubsampling(sample,sample,0,0);
                decoded=reader.read(0,params);
            }finally{reader.dispose();}
            BufferedImage clean=orient(decoded,orientation(bytes,png),png);
            var buffer=new ByteArrayOutputStream();
            try(var output=new MemoryCacheImageOutputStream(buffer)){
                check(ImageIO.write(clean,png?"png":"jpeg",output),"图片编码失败");
            }
            check(buffer.size()<=MAX_BYTES,"图片处理后超过3MB，请压缩后上传");
            return buffer.toByteArray();
        }catch(Failure e){throw e;}
        catch(IOException|RuntimeException e){throw new Failure(400,"图片数据无效");}
        finally{workers.release();}
    }

    // Read only the orientation in the first TIFF directory. Ignore invalid optional tags.
    static int orientation(byte[] data,boolean png){
        var b=ByteBuffer.wrap(data);
        int offset=png?8:2;
        while(offset+12<=data.length){
            int start,end;
            if(png){
                int size=b.getInt(offset);
                if(size<0||size>data.length-offset-12)break;
                start=offset+8;
                end=start+size;
                offset=end+4;
                if(b.getInt(start-4)!=0x65584966)continue; // eXIf
            }else{
                int marker=Short.toUnsignedInt(b.getShort(offset));
                if(marker==0xffda||marker==0xffd9)break;
                int size=Short.toUnsignedInt(b.getShort(offset+2));
                if(size<2||size>data.length-offset-2)break;
                start=offset+4;
                offset=end=offset+2+size;
                if(marker!=0xffe1||size<16||b.getInt(start)!=0x45786966||b.getShort(start+4)!=0)continue;
                start+=6;
            }
            if(end-start<8)return 1;
            var t=b.slice(start,end-start);
            if(t.getShort(0)==0x4949)t.order(ByteOrder.LITTLE_ENDIAN);
            else if(t.getShort(0)!=0x4d4d)return 1;
            int pos=t.getInt(4);
            if(t.getShort(2)!=42||pos<8||pos>t.limit()-2)return 1;
            int n=Short.toUnsignedInt(t.getShort(pos));
            for(int i=pos+2;n-->0&&i<=t.limit()-12;i+=12){
                if(t.getShort(i)==0x112&&t.getShort(i+2)==3&&t.getInt(i+4)==1){
                    int value=t.getShort(i+8);
                    return value>=1&&value<=8?value:1;
                }
            }
            break;
        }
        return 1;
    }

    static BufferedImage orient(BufferedImage src,int value,boolean png){
        int w=src.getWidth(),h=src.getHeight();
        var output=new BufferedImage(value>=5?h:w,value>=5?w:h,png?BufferedImage.TYPE_INT_ARGB:BufferedImage.TYPE_INT_RGB);
        var transform=switch(value){
            case 2 -> new AffineTransform(-1,0,0,1,w,0);
            case 3 -> new AffineTransform(-1,0,0,-1,w,h);
            case 4 -> new AffineTransform(1,0,0,-1,0,h);
            case 5 -> new AffineTransform(0,1,1,0,0,0);
            case 6 -> new AffineTransform(0,1,-1,0,h,0);
            case 7 -> new AffineTransform(0,-1,-1,0,h,w);
            case 8 -> new AffineTransform(0,-1,1,0,0,w);
            default -> new AffineTransform();
        };
        var g=output.createGraphics();
        try{g.drawImage(src,transform,null);}finally{g.dispose();}
        return output;
    }
}
